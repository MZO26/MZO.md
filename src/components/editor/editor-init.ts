import { showNotification } from "@/api/api";
import { appEvents } from "@/api/event-emitter";
import { recreateEditorState } from "@/components/editor/editor-actions";
import { editorCommands, registerCommands } from "@/components/editor/editor-commands";
import { updateStats } from "@/components/editor/editor-ui";
import { applyView, restoreSidebarScope } from "@/components/sidebar/sidebar-views";
import { Callout } from "@/extensions/callouts";
import { SelectionHighlight } from "@/extensions/decorations/active-highlight";
import { DuplicateLinkWidget } from "@/extensions/decorations/duplicate-link";
import { NoteInfoWidget } from "@/extensions/decorations/note-info";
import { Placeholder } from "@/extensions/decorations/placeholder";
import { TocSelectedHeading } from "@/extensions/decorations/selected-heading";
import { DropHandler } from "@/extensions/editor-handler/drop-handler";
import { MasterShortcuts } from "@/extensions/editor-handler/editor-shortcuts";
import { openLightbox } from "@/extensions/editor-handler/lightbox";
import {
  GoogleDocsCleanup,
  PasteHandler,
  SecurityCleanup,
  WordCleanup,
} from "@/extensions/editor-handler/paste-handler";
import {
  KbSelectionCommands,
  SelectionWrapper,
} from "@/extensions/editor-handler/selection-wrappers";
import { Highlight } from "@/extensions/highlight";
import { InputRules } from "@/extensions/input-rules";
import { CustomBlockquote } from "@/extensions/overrides/blockquote";
import { CodeblockHandler } from "@/extensions/overrides/codeblock/codeblock-handler";
import { lowlight } from "@/extensions/overrides/codeblock/lowlight";
import { MermaidBlock } from "@/extensions/overrides/codeblock/mermaid";
import { CustomHeading, TitleEnforcer } from "@/extensions/overrides/headings";
import { stripRemoteImages } from "@/extensions/overrides/image/image";
import { LinkWithTitle } from "@/extensions/overrides/link";
import { CustomBlockMath, CustomInlineMath } from "@/extensions/overrides/mathematics/mathematics";
import { handleMathClick } from "@/extensions/overrides/mathematics/mathematics-dialog";
import { TableHandler } from "@/extensions/overrides/table-handler";
import { CustomUnderline } from "@/extensions/overrides/underline";
import { DocSearch } from "@/extensions/search-replace";
import { NoteTagHandler } from "@/extensions/tag/tag-handler";
import { SelectionMetrics, TextMetrics } from "@/extensions/text-metrics";
import { initTableOfContents } from "@/extensions/toc";
import {
  resolveDocLinks,
  resolveGhostLink,
  WikilinkHandler,
} from "@/extensions/wikilink/wikilink-handler";
import { debouncedSaveNote, handleSelectNote, waitForFlush } from "@/notes/note-actions";
import { noteStore, stateStore } from "@/state/state";
import { NODE_BASELINE, SHARED_KATEX_OPTIONS, YIELD_MS } from "@/utils/constants";
import { rendererLogger, sleep } from "@/utils/helpers";
import { createGlobalSpinner, requireElement } from "@/utils/ui";
import { isNoteID, type Id, type Note } from "@shared/schemas/note-schema";
import type { AppSettings } from "@shared/schemas/store-schema";
import { APP_EVENTS, EMPTY_DOC, MAX_CHARACTERS } from "@shared/shared-constants";
import { Editor } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { ListKit } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import "katex/dist/katex.min.css";

export const updateToc = initTableOfContents();

function initEditor(settings: Partial<Readonly<AppSettings>>): Editor {
  const editorWrapper = requireElement<HTMLDivElement>("#editor");
  const editor = new Editor({
    element: editorWrapper,
    extensions: getNoteEditorExtensions(),
    editorProps: {
      transformPastedHTML: stripRemoteImages,
      attributes: {
        spellcheck: settings.spellcheck ? "true" : "false",
      },
    },
    autofocus: true,
    onFocus: () => appEvents.emit(APP_EVENTS.UNSET_HOVER),
  });
  editor.on("update", async ({ transaction }) => {
    if (!transaction.docChanged) return;
    await appEvents.emitAsync(APP_EVENTS.SAVE_NOTE);
  });
  return editor;
}

function getNoteEditorExtensions() {
  return [
    PasteHandler,
    GoogleDocsCleanup,
    WordCleanup,
    SecurityCleanup,
    DropHandler,
    Markdown,
    MasterShortcuts,
    InputRules,
    CustomUnderline,
    Highlight,
    WikilinkHandler.configure({
      onClick: async (id, title) =>
        appEvents.emitAsync(APP_EVENTS.HANDLE_WIKILINK_CLICK, { id, title }),
    }),
    Placeholder,
    TextMetrics.configure({
      limit: MAX_CHARACTERS,
    }),
    Image.configure({
      allowBase64: true,
      resize: {
        enabled: true,
        directions: ["bottom-right"],
        minWidth: 50,
        minHeight: 50,
        alwaysPreserveAspectRatio: true,
      },
      HTMLAttributes: { loading: "lazy" },
    }),
    NoteTagHandler.configure({
      onClick: async (id: string) => appEvents.emitAsync(APP_EVENTS.APPLY_VIEW, id),
    }),
    Table.configure({
      resizable: true,
      allowTableNodeSelection: true,
      lastColumnResizable: true,
      handleWidth: 5,
      HTMLAttributes: { class: "table" },
    }),
    TableRow,
    TableHeader.configure({
      HTMLAttributes: { class: "th" },
    }),
    TableCell.configure({
      HTMLAttributes: { class: "td" },
    }),
    CustomHeading.configure({
      levels: [1, 2, 3, 4, 5, 6],
    }),
    StarterKit.configure({
      codeBlock: false,
      heading: false,
      underline: false,
      blockquote: false,
      undoRedo: {
        depth: 20,
      },
      link: false,
      dropcursor: {
        width: 2,
        class: "editor-dropcursor",
      },
    }),
    ListKit.configure({
      bulletList: false,
      orderedList: false,
      listItem: false,
      listKeymap: false,
      taskItem: {
        nested: false,
      },
    }),
    LinkWithTitle.configure({
      openOnClick: false,
      defaultProtocol: "https",
      autolink: true,
      linkOnPaste: true,
      HTMLAttributes: {
        target: "_blank",
        rel: "noopener noreferrer",
      },
      isAllowedUri: (url, ctx) => {
        if (!ctx.defaultValidate(url)) return false;
        return true;
      },
    }),
    MermaidBlock.configure({
      lowlight,
      enableTabIndentation: true,
      tabSize: 2,
      defaultLanguage: "text",
      HTMLAttributes: {
        spellcheck: false,
      },
    }),
    CodeblockHandler,
    CustomInlineMath.configure({
      onClick: handleMathClick,
      katexOptions: SHARED_KATEX_OPTIONS,
    }),
    CustomBlockMath.configure({
      onClick: handleMathClick,
      katexOptions: SHARED_KATEX_OPTIONS,
    }),
    CustomBlockquote,
    DocSearch,
    SelectionWrapper,
    SelectionMetrics,
    KbSelectionCommands,
    SelectionHighlight,
    NoteInfoWidget,
    DuplicateLinkWidget,
    TocSelectedHeading,
    TitleEnforcer,
    Callout,
    TableHandler,
  ];
}

function setupEditorListeners(editorWrapper: HTMLDivElement, editor: Editor) {
  const unsubCommands = registerCommands(editor, editorCommands);
  const unsubAppEvents = appEvents.onMany({
    [APP_EVENTS.SAVE_NOTE]: () => {
      const activeId = stateStore.get("activeId") as Id | null;
      if (!activeId) return;
      if (!stateStore.get("isDirty")) stateStore.setState({ isDirty: true });
      debouncedSaveNote(activeId, { flush: false });
    },
    [APP_EVENTS.UNSET_HOVER]: () => {
      if (stateStore.get("hoverId") !== null) {
        rendererLogger.devLog("Resetting hover");
        stateStore.setState({ hoverId: null });
      }
    },
    /* eslint-disable @typescript-eslint/no-misused-promises */
    [APP_EVENTS.APPLY_VIEW]: async (id: string) => {
      const normalizedTag = id.trim().toLowerCase();
      const { activeId, isDirty, activeTag } = stateStore.getState();
      if (!normalizedTag || !activeId) return;
      const saved = isDirty ? await waitForFlush(activeId) : true;
      if (!saved) return;
      if (!activeTag || activeTag !== normalizedTag) {
        await applyView(normalizedTag);
      } else await applyView(null);
    },
    [APP_EVENTS.HANDLE_WIKILINK_CLICK]: async ({ id, title }: { id: Id | null; title: string }) => {
      if (!id || !isNoteID(id)) {
        const activeId = stateStore.get("activeId") as Id | null;
        if (!activeId) return;
        const noteId = await resolveGhostLink(editor, title);
        if (!noteId) return;
        await handleSelectNote(noteId);
        await waitForFlush(noteId);
        restoreSidebarScope();
        return;
      }
      const noteExists = noteStore.get("noteIndex").has(id);
      if (!noteExists) {
        rendererLogger.devLog("[Wikilink configure]: Note not found.");
        return;
      }
      const loading = createGlobalSpinner();
      await loading.wrap(() => handleSelectNote(id));
      restoreSidebarScope();
    },
  });
  const handleContextMenu = (event: MouseEvent) => {
    if (!(event.target instanceof HTMLElement)) return;
    if (event.target.closest(".selectedCell")) {
      event.preventDefault();
      window.electronAPI.showContextMenu("table");
    }
  };
  const handleImageLightbox = (event: MouseEvent) => {
    if (!(event.target instanceof HTMLImageElement)) return;
    const img = document.createElement("img");
    Object.assign(img, {
      src: event.target.src,
      alt: event.target.alt,
    });
    void openLightbox(img).catch(rendererLogger.appError);
  };
  const handleErrorEvent = (event: ErrorEvent) => {
    if (!(event.target instanceof HTMLImageElement)) return;
    const pos = editor.view.posAtDOM(event.target, 0);
    editor
      .chain()
      .focus()
      .deleteRange({ from: pos, to: pos + 1 })
      .run();
  };
  editorWrapper.addEventListener("contextmenu", handleContextMenu);
  editorWrapper.addEventListener("error", handleErrorEvent, { capture: true });
  editorWrapper.addEventListener("dblclick", handleImageLightbox);
  return function unsubscribe() {
    unsubAppEvents();
    unsubCommands();
    editorWrapper.removeEventListener("contextmenu", handleContextMenu);
    editorWrapper.removeEventListener("error", handleErrorEvent, {
      capture: true,
    });
    editorWrapper.removeEventListener("dblclick", handleImageLightbox);
  };
}

async function initEditorContent({ note, editor }: { note: Readonly<Note>; editor: Editor }) {
  try {
    if (note.content.content && note.content.content.length > NODE_BASELINE) await sleep(YIELD_MS);
    recreateEditorState(editor, note.content);
    resolveDocLinks(editor);
    updateStats(editor);
  } catch (error) {
    rendererLogger.appError("Invalid Editor content:", error);
    recreateEditorState(editor, EMPTY_DOC);
    editor.setEditable(false, false);
    updateStats(editor, { override: true });
    await showNotification("Invalid content detected", "Couldn't load content");
    return;
  }
}

export { initEditor, initEditorContent, setupEditorListeners };
