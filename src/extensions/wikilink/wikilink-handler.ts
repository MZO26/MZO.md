import { getRelatedNotes } from "@/api/api";
import { truncateTitle } from "@/components/editor/editor-generators";
import { handleCreateNote } from "@/notes/note-actions";
import { memoize, rendererLogger, withLatestGuard } from "@/utils/helpers";
import { useCore } from "@/utils/registry";
import { WikiLink } from "@shared/extensions/wikilinks";
import { isNoteID, type Id, type Note, type NoteListItem } from "@shared/schemas/note-schema";
import { noteStore, stateStore } from "@shared/state";
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export interface AutocompleteState {
  from: number;
  to: number;
  autocompleteText: string;
  noteId: Id;
  title: string;
}

const autocompleteKey = new PluginKey<AutocompleteState>("wikilink-autocomplete");
const wikilinkClickHandlerKey = new PluginKey("wikilink-click-handler");

const WikilinkHandler = WikiLink.extend({
  priority: 150,
  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        const state = autocompleteKey.getState(editor.state);
        if (!state) return false;
        return editor
          .chain()
          .focus()
          .insertWikiLink({
            from: state.from,
            to: state.to,
            id: state.noteId,
            title: state.title,
          })
          .run();
      },
      Backspace: () => {
        const { $from, empty } = this.editor.state.selection;
        if (!empty) return false;
        const nodeBefore = $from.nodeBefore;
        if (nodeBefore?.type.name === "wikilink") {
          const title = nodeBefore.attrs["title"] || "";
          const from = $from.pos - nodeBefore.nodeSize;
          return this.editor.chain().insertContentAt({ from, to: $from.pos }, `[[${title}]`).run();
        }
        return false;
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: wikilinkClickHandlerKey,
        props: {
          handleClickOn: (_view, _pos, node, _nodePos, event) => {
            if (node.type.name !== this.name) return false;
            event.preventDefault();
            event.stopPropagation();
            const id = node.attrs["id"] || null;
            const title = node.attrs["title"] || "";
            void Promise.try(() => this.options.onClick?.(id, title)).catch(
              rendererLogger.appError,
            );
            return true;
          },
        },
      }),

      new Plugin({
        key: autocompleteKey,
        state: {
          init: () => null,
          apply: (tr, pluginState, _oldEditorState, newEditorState): AutocompleteState | null => {
            const meta = tr.getMeta(autocompleteKey) as { id: Id; title: string } | undefined;
            if (meta) {
              const ctx = getWikilinkContext(newEditorState);
              if (!ctx || ctx.rawQuery) return pluginState;
              return {
                from: ctx.pos - 2,
                to: ctx.pos,
                autocompleteText: meta.title + "]]",
                noteId: meta.id,
                title: meta.title,
              };
            }
            if (!tr.docChanged && !tr.selectionSet) return pluginState;
            const ctx = getWikilinkContext(newEditorState);
            if (!ctx || !ctx.rawQuery) return null;
            const normalizedQuery = ctx.rawQuery.trimStart().toLowerCase();
            if (!normalizedQuery) return null;
            const currentId = stateStore.get("activeId");
            let bestMatch: NoteListItem | null = null;
            for (const note of getSortedNotes(noteStore.get("notes"))) {
              if (note.id === currentId) continue;
              if (note.title.toLowerCase().startsWith(normalizedQuery)) {
                bestMatch = note;
                break;
              }
            }
            if (!bestMatch) return null;
            return {
              from: ctx.pos - ctx.rawQuery.length - 2,
              to: ctx.pos,
              autocompleteText: bestMatch.title.slice(ctx.rawQuery.length) + "]]",
              noteId: bestMatch.id,
              title: bestMatch.title,
            };
          },
        },
        view: () => {
          const local: { lastPos: number | null } = { lastPos: null };
          return {
            update: (view, prevState) => {
              if (view.state.doc.eq(prevState.doc) && view.state.selection.eq(prevState.selection))
                return;
              const ctx = getWikilinkContext(view.state);
              if (!ctx || ctx.rawQuery) {
                local.lastPos = null;
                return;
              }
              if (local.lastPos === ctx.pos) return;
              local.lastPos = ctx.pos;
              const activeId = stateStore.get("activeId") as Id | null;
              getNoteSuggestion(activeId)
                .then((note) => {
                  if (!note) return;
                  view.dispatch(
                    view.state.tr.setMeta(autocompleteKey, { id: note.id, title: note.title }),
                  );
                })
                .catch(rendererLogger.appError);
            },
          };
        },
        props: {
          decorations(state) {
            const pluginState = autocompleteKey.getState(state);
            if (!pluginState || !pluginState.autocompleteText) {
              return DecorationSet.empty;
            }
            return DecorationSet.create(state.doc, [
              Decoration.widget(
                pluginState.to,
                () => {
                  const span = document.createElement("span");
                  span.className = "autocomplete";
                  span.textContent = pluginState.autocompleteText;
                  return span;
                },
                { side: 1 },
              ),
            ]);
          },
        },
      }),
    ];
  },
});

function getWikilinkContext(state: EditorState): { pos: number; rawQuery: string } | null {
  const { selection } = state;
  const { $from, empty } = selection;
  if (
    !empty ||
    $from.parent.type.spec.code ||
    !$from.parent.type.isTextblock ||
    !$from.parent.type.inlineContent
  )
    return null;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.spec.isolating) return null;
  }
  const $head = selection.$head;
  const lookbackStart = Math.max(0, $head.parentOffset - 60);
  const textBefore = $head.parent.textContent.slice(lookbackStart, $head.parentOffset);
  const openBracketIdx = textBefore.lastIndexOf("[[");
  if (openBracketIdx === -1) return null;
  const rawQuery = textBefore.slice(openBracketIdx + 2);
  if (rawQuery.includes("]")) return null;
  return { pos: $head.pos, rawQuery };
}

const getNoteSuggestion = withLatestGuard(async (isStale, activeId: Id | null) => {
  if (!activeId) return;
  const result = await getRelatedNotes(activeId);
  if (isStale()) return;
  if (!result.success) return;
  return result.data[0];
});

const getSortedNotes = memoize((notes: readonly NoteListItem[]) => {
  return notes.toSorted((a, b) => a.title.length - b.title.length);
});

const resolveGhostLink = withLatestGuard(async (isStale, editor: Editor, title: Note["title"]) => {
  const truncated = truncateTitle(title);
  if (!truncated) return;
  const activeId = stateStore.get("activeId");
  const normalizedOriginal = title.trim().toLowerCase();
  const normalizedTruncated = truncated.toLowerCase();
  const notes = noteStore.get("notes");
  const existingNote = notes.find((n) => n.title.trim().toLowerCase() === normalizedTruncated);
  const noteId =
    existingNote?.id ??
    (await handleCreateNote({
      activeTitle: truncated,
      shouldNavigate: false,
    }));
  if (isStale() || !noteId || stateStore.get("activeId") !== activeId) return;
  const resolvedTitle = existingNote?.title ?? truncated;
  editor.commands.command(({ tr, state, dispatch }) => {
    const wikilinkType = state.schema.nodes["wikilink"];
    if (!wikilinkType) return false;
    let modified = false as boolean;
    state.doc.descendants((node, currentPos) => {
      if (node.type.spec.code) return false;
      if (node.type !== wikilinkType) return true;
      if (node.marks.some((mark) => mark.type.spec.code)) return false;
      const nodeId = node.attrs["id"];
      if (nodeId) return false;
      const rawTitle = node.attrs["title"] || "";
      const normalizedTitle = rawTitle.trim().toLowerCase();
      const isMatch =
        normalizedTitle === normalizedOriginal ||
        truncateTitle(normalizedTitle).toLowerCase() === normalizedTruncated;
      if (isMatch) {
        modified = true;
        if (dispatch) {
          tr.setNodeMarkup(currentPos, undefined, {
            ...node.attrs,
            id: noteId,
            title: resolvedTitle,
          });
        }
      }
      return false;
    });
    if (modified && dispatch) {
      tr.setMeta("addToHistory", false);
    }
    return modified;
  });
  return noteId;
});

function resolveDocLinks(editor: Editor) {
  const notes = noteStore.get("notes");
  const titleMap = new Map(notes.map((n) => [n.title.trim(), n.id]));
  editor.commands.command(({ tr, state, dispatch }) => {
    const wikilinkType = state.schema.nodes["wikilink"];
    if (!wikilinkType) return false;
    let modified = false as boolean;
    state.doc.descendants((node, pos) => {
      if (node.type.spec.code) return false;
      if (node.type !== wikilinkType) return true;
      if (node.marks.some((mark) => mark.type.spec.code)) return false;
      const title = typeof node.attrs["title"] === "string" ? node.attrs["title"].trim() : "";
      if (!title) return false;
      rendererLogger.devLog(`Checking wikilink: ${title} at pos ${pos}`);
      const targetId = titleMap.get(title);
      if (targetId && node.attrs["id"] !== targetId) {
        if (dispatch) {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: targetId });
        }
        modified = true;
      }
      return false;
    });
    if (modified && dispatch) tr.setMeta("addToHistory", false);
    return modified;
  });
}

function downgradeDocLinks(noteIndex: Map<Id, NoteListItem>) {
  const { editor } = useCore("editor");
  editor.commands.command(({ tr, state, dispatch }) => {
    const wikilinkType = state.schema.nodes["wikilink"];
    if (!wikilinkType) return false;
    let modified = false as boolean;
    state.doc.descendants((node, pos) => {
      if (node.type.spec.code) return false;
      if (node.type !== wikilinkType) return true;
      if (node.marks.some((mark) => mark.type.spec.code)) return false;
      const nodeId = node.attrs["id"];
      if (nodeId && isNoteID(nodeId) && !noteIndex.has(nodeId)) {
        if (dispatch) {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: null });
        }
        modified = true;
      }
      return false;
    });
    if (modified && dispatch) tr.setMeta("addToHistory", false);
    return modified;
  });
}

export { downgradeDocLinks, resolveDocLinks, resolveGhostLink, WikilinkHandler };
