import { exportNote, getNoteById, pin } from "@/api/api";
import {
  getHTMLContentBetween,
  getMarkdownContentBetween,
} from "@/components/editor/editor-actions";
import { getExportContent } from "@/notes/export-actions";
import {
  handleDeleteNote,
  handleDuplicateNote,
  handleExtractToNote,
  waitForFlush,
} from "@/notes/note-actions";
import { confirmWithDialog, rendererLogger } from "@/utils/helpers";
import { useCore, useDialog } from "@/utils/registry";
import { showToast } from "@/utils/toast";
import { requireElement } from "@/utils/ui";
import type { Id } from "@shared/schemas/note-schema";
import {
  getCachedEditorExtensions,
  getMarkdownManager,
  type ExportRequest,
} from "@shared/schemas/request-schema";
import { TABLE_ACTIONS } from "@shared/shared-constants";
import type { TableAction } from "@shared/shared-types";
import { noteStore, stateStore } from "@shared/state";
import { generateHTML } from "@tiptap/core";

function triggerTableMenu(action: TableAction) {
  const { editor } = useCore("editor");
  const chain = editor.chain().focus();
  switch (action) {
    case TABLE_ACTIONS.ADD_ROW_BEFORE:
      chain.addRowBefore().run();
      break;
    case TABLE_ACTIONS.ADD_ROW_AFTER:
      chain.addRowAfter().run();
      break;
    case TABLE_ACTIONS.ADD_COLUMN_BEFORE:
      chain.addColumnBefore().run();
      break;
    case TABLE_ACTIONS.ADD_COLUMN_AFTER:
      chain.addColumnAfter().run();
      break;
    case TABLE_ACTIONS.DELETE_ROW:
      chain.deleteRow().run();
      break;
    case TABLE_ACTIONS.DELETE_COLUMN:
      chain.deleteColumn().run();
      break;
    case TABLE_ACTIONS.DELETE_TABLE:
      chain.deleteTable().run();
      break;
    default:
      action satisfies never;
      break;
  }
}

async function triggerSingleExport(id: Id, extension: ExportRequest["extension"]) {
  const result = await getExportContent(id, extension);
  if (!result.success) {
    rendererLogger.appError("[exportTrigger]: Failed to fetch note data:", result.error);
    showToast("Failed to export note", { type: "error" });
    return;
  }
  const exported = await exportNote(result.data);
  if (!exported.success) {
    const error = exported.error;
    switch (error) {
      case "CANCELLED_OPERATION":
        rendererLogger.devLog("[exportTrigger]: Cancelled Operation");
        return;
      default:
        rendererLogger.appError("[exportTrigger]: Failed to write file:", exported.error);
        showToast("Failed to export note", { type: "error" });
        return;
    }
  }
  showToast(`Exported file as .${extension.toUpperCase()}`, { type: "info" });
}

async function triggerCopyMarkdown(id: Id) {
  const result = await getNoteById(id);
  if (!result.success) {
    rendererLogger.appError("[onTriggerCopyMarkdown]: Failed to fetch note data:", result.error);
    showToast("Failed to get markdown", { type: "error" });
    return;
  }
  const markdown = getMarkdownManager().serialize(result.data.content);
  if (!markdown) {
    showToast("Failed to get markdown", { type: "error" });
    return;
  }
  try {
    await navigator.clipboard.writeText(markdown);
    showToast("Copied to clipboard", { type: "info" });
  } catch (error) {
    showToast("Failed to copy to clipboard", { type: "error" });
    rendererLogger.appError("[triggerCopyMarkdown]: Failed to copy as markdown:", error);
  }
}

async function triggerCopyRichText(id: Id) {
  const result = await getNoteById(id);
  if (!result.success) {
    rendererLogger.appError("[onTriggerCopyRichText]: Failed to fetch note data:", result.error);
    showToast("Failed to get rich text", { type: "error" });
    return;
  }
  const html = generateHTML(result.data.content, getCachedEditorExtensions());
  const plain = result.data.plain_text;
  if (!html || !plain) return;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      }),
    ]);
    showToast("Copied to clipboard", { type: "info" });
  } catch (error) {
    showToast("Failed to copy to clipboard", { type: "error" });
    rendererLogger.appError("[onTriggerCopyRichText]: Failed to copy markdown:", error);
  }
}

async function triggerCopySelectionMarkdown() {
  const { editor } = useCore("editor");
  const { from, to } = editor.state.selection;
  if (from === to) return;
  const markdown = getMarkdownContentBetween(editor, from, to);
  if (!markdown) return;
  try {
    await navigator.clipboard.writeText(markdown);
    showToast("Copied to clipboard", { type: "info" });
  } catch (error) {
    showToast("Failed to copy selection as markdown", { type: "error" });
    rendererLogger.appError(
      "[triggerCopySelectionMarkdown]: Failed to copy selection as markdown:",
      error,
    );
  }
}

async function triggerCopySelectionRichText() {
  const { editor } = useCore("editor");
  const { state } = editor;
  const { from, to } = state.selection;
  if (from === to) return;
  const html = getHTMLContentBetween(editor, from, to);
  const plain = state.doc.textBetween(Math.min(from, to), Math.max(from, to), "\n");
  if (!html && !plain) return;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      }),
    ]);
    showToast("Copied to clipboard", { type: "info" });
  } catch (error) {
    rendererLogger.appError(
      "[triggerCopySelectionRichText]: Failed to copy selection as rich text:",
      error,
    );
    showToast("Failed to copy selection as rich text", { type: "error" });
  }
}

async function triggerExtractToNote() {
  const activeId = stateStore.get("activeId") as Id | null;
  if (!activeId) return;
  const { editor } = useCore("editor");
  const { selection } = editor.state;
  if (selection.empty) return;
  const fragment = selection.content().content;
  const json = fragment.toJSON();
  if (!json) return;
  const result = await handleExtractToNote(activeId, json);
  if (!result) return;
  editor
    .chain()
    .focus()
    .insertWikiLink({
      from: selection.from,
      to: selection.to,
      id: result.id,
      title: result.title,
    })
    .run();
  await waitForFlush(activeId);
}

async function triggerSingleDelete(id: Id) {
  const { deleteDialog } = useDialog("deleteDialog");
  const titleEl = requireElement<HTMLSpanElement>(".delete-dialog-title", deleteDialog);
  const confirmed = await confirmWithDialog(deleteDialog, titleEl, "Delete this note?");
  if (!confirmed) return;
  await handleDeleteNote(id);
}

async function triggerPin(id: Id) {
  const result = await pin(id);
  if (!result.success) {
    rendererLogger.appError("[onTriggerPin]: Failed to toggle pin:", result.error);
    showToast("Failed to toggle pin", { type: "error" });
    return;
  }
  noteStore.setState((state) => {
    const existingNote = state.noteIndex.get(id);
    if (!existingNote) return state;
    const updatedNote = { ...existingNote, pinned: result.data };
    const nextNoteIndex = new Map(state.noteIndex);
    nextNoteIndex.set(updatedNote.id, updatedNote);
    return {
      notes: state.notes.map((n) => (n.id === id ? updatedNote : n)),
      noteIndex: nextNoteIndex,
    };
  });
}

async function triggerDuplicate(id: Id) {
  const result = await getNoteById(id);
  if (!result.success) {
    rendererLogger.appError(
      "[onTriggerDuplicate]: Failed to fetch note for duplication:",
      result.error,
    );
    showToast("Failed to duplicate note", { type: "error" });
    return;
  }
  await handleDuplicateNote(result.data).catch((error: unknown) => {
    (rendererLogger.appError(
      "[onTriggerDuplicate -> handleDuplicateNote]: Error duplicating Note",
      error,
    ),
      showToast("Failed to duplicate note", { type: "error" }));
  });
}

export {
  triggerCopyMarkdown,
  triggerCopyRichText,
  triggerCopySelectionMarkdown,
  triggerCopySelectionRichText,
  triggerDuplicate,
  triggerExtractToNote,
  triggerPin,
  triggerSingleDelete,
  triggerSingleExport,
  triggerTableMenu,
};
