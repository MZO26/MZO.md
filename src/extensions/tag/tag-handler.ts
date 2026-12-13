import { getSuggestedTag } from "@/api/api";
import { UNTAGGED } from "@/utils/constants";
import { memoize, rendererLogger, withLatestGuard } from "@/utils/helpers";
import { NoteTag } from "@shared/extensions/tag";
import type { Id, NoteListItem, Tag } from "@shared/schemas/note-schema";
import { noteStore, stateStore } from "@shared/state";
import type { JSONContent } from "@tiptap/core";
import { type EditorState, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const TAG_REGEX = /(?:^|\s)#(\p{L}[\p{L}\p{N}_-]{0,99})?$/u;

export interface TagAutocompleteState {
  from: number;
  to: number;
  autocompleteText: string;
  tagId: string;
}

const tagAutocompleteKey = new PluginKey<TagAutocompleteState>("tagAutocomplete");
const tagClickHandlerKey = new PluginKey("tag-click-handler");

const NoteTagHandler = NoteTag.extend({
  priority: 150,
  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        const state = tagAutocompleteKey.getState(editor.state);
        if (!state) return false;
        return editor
          .chain()
          .focus()
          .insertNoteTag({
            from: state.from,
            to: state.to,
            id: state.tagId,
          })
          .run();
      },
      Backspace: () => {
        const { $from, empty } = this.editor.state.selection;
        if (!empty) return false;
        const nodeBefore = $from.nodeBefore;
        if (nodeBefore?.type.name === "noteTag") {
          const title = nodeBefore.attrs["id"] || "";
          const from = $from.pos - nodeBefore.nodeSize;
          return this.editor.chain().insertContentAt({ from, to: $from.pos }, `#${title}`).run();
        }
        return false;
      },
    };
  },

  addProseMirrorPlugins() {
    const clickPlugin = new Plugin({
      key: tagClickHandlerKey,
      props: {
        handleClickOn: (_view, _pos, node, _nodePos, event) => {
          if (node.type.name !== this.name || !node.attrs["id"]) return false;
          event.preventDefault();
          event.stopPropagation();
          void this.options.onClick?.(node.attrs["id"]);
          return true;
        },
      },
    });

    const autoCompletePlugin = new Plugin({
      key: tagAutocompleteKey,
      state: {
        init: () => null,
        apply: (tr, pluginState, _old, newState): TagAutocompleteState | null => {
          const meta = tr.getMeta(tagAutocompleteKey) as { tag: string } | undefined;
          if (meta) {
            const ctx = getTagContext(newState);
            if (!ctx || ctx.rawQuery) return pluginState;
            return { from: ctx.pos - 1, to: ctx.pos, autocompleteText: meta.tag, tagId: meta.tag };
          }
          if (!tr.docChanged && !tr.selectionSet) return pluginState;
          const ctx = getTagContext(newState);
          if (!ctx || !ctx.rawQuery) return null;
          const normalizedQuery = ctx.rawQuery.trim().toLowerCase();
          if (!normalizedQuery) return null;
          const tagMatch = getSortedTags(noteStore.get("notes")).find((tag) =>
            tag.toLowerCase().startsWith(normalizedQuery),
          );
          if (!tagMatch) return null;
          return {
            from: ctx.pos - ctx.rawQuery.length - 1,
            to: ctx.pos,
            autocompleteText: tagMatch.slice(ctx.rawQuery.length),
            tagId: tagMatch,
          };
        },
      },
      view: () => {
        const local = { lastPos: -1 };
        return {
          update: (view, prevState) => {
            if (view.state.doc.eq(prevState.doc) && view.state.selection.eq(prevState.selection))
              return;
            const ctx = getTagContext(view.state);
            if (!ctx || ctx.rawQuery) {
              local.lastPos = -1;
              return;
            }
            if (local.lastPos === ctx.pos) return;
            local.lastPos = ctx.pos;
            const activeId = stateStore.get("activeId") as Id | null;
            getSuggestion(activeId)
              .then((tag) => {
                if (!tag) return;
                view.dispatch(view.state.tr.setMeta(tagAutocompleteKey, { tag }));
              })
              .catch(rendererLogger.appError);
          },
        };
      },
      props: {
        decorations(state) {
          const pluginState = tagAutocompleteKey.getState(state);
          if (!pluginState || !pluginState.autocompleteText) return DecorationSet.empty;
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
    });
    return [clickPlugin, autoCompletePlugin];
  },
});

const getSortedTags = memoize((notes: readonly NoteListItem[]) => {
  const tagSet = new Set<Tag>();
  for (const note of notes) {
    if (note.tags.length > 0) {
      for (const tag of note.tags) {
        tagSet.add(tag);
      }
    }
  }
  return Array.from(tagSet).sort((a, b) => a.length - b.length);
});

function getTagContext(state: EditorState): { pos: number; rawQuery: string } | null {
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
  const lookbackStart = Math.max(0, $head.parentOffset - 100);
  const textBefore = $head.parent.textContent.slice(lookbackStart, $head.parentOffset);
  if (textBefore.lastIndexOf("#") === -1) return null;
  const match = TAG_REGEX.exec(textBefore);
  if (!match) return null;
  const rawQuery = match[1] ?? "";
  if (!rawQuery && $head.parentOffset === 1) return null;
  return { pos: $head.pos, rawQuery };
}

const getSuggestion = withLatestGuard(async (isStale, activeId: Id | null) => {
  if (!activeId) return;
  const tagResult = await getSuggestedTag(activeId);
  if (isStale()) return;
  if (!tagResult.success) return;
  return tagResult.data;
});

function getTags(doc: JSONContent) {
  const seen = new Set<string>();
  const stack: JSONContent[] = [doc];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) continue;
    if (node.type === "noteTag") {
      const name = node.attrs?.["id"];
      if (typeof name === "string") {
        const normalized = name.trim().toLowerCase();
        if (normalized.length > 0 && normalized.length <= 100) {
          seen.add(normalized);
        }
      }
      continue;
    }
    if (Array.isArray(node.content)) {
      for (let i = node.content.length - 1; i >= 0; i--) {
        const child = node.content[i];
        if (child) stack.push(child);
      }
    }
  }
  return Array.from(seen);
}

function addActiveTagToDoc(doc: JSONContent, activeTag: string | null): JSONContent {
  if (!activeTag || activeTag === UNTAGGED) return doc;
  const normalizedTag = activeTag.trim().toLowerCase();
  if (!normalizedTag || getTags(doc).some((t) => t === normalizedTag)) return doc;
  const tagNode = {
    type: "noteTag",
    attrs: { id: normalizedTag },
  };
  const spaceNode = { type: "text", text: " " };
  const content = [...(doc.content ?? [])];
  const tagPIdx = content.findIndex(
    (node) =>
      node.type === "paragraph" &&
      Array.isArray(node.content) &&
      node.content.some((child) => child.type === "noteTag"),
  );
  if (tagPIdx !== -1) {
    content[tagPIdx] = {
      ...content[tagPIdx],
      content: [...(content[tagPIdx]?.content || []), tagNode, spaceNode],
    };
  } else {
    const tagParagraph = { type: "paragraph", content: [tagNode, spaceNode] };
    if (content[0]?.type === "heading") {
      content.splice(1, 0, tagParagraph);
    } else {
      content.unshift(tagParagraph);
    }
  }
  return { ...doc, content };
}

export { addActiveTagToDoc, NoteTagHandler };
