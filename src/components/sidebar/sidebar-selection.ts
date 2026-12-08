import { exportManyNotes, getAllBackup, getManyById, pinMany } from "@/api/api";
import { getCachedEditorExtensions, getMarkdownManager } from "@/components/editor/editor-actions";
import { updateSelectionUI } from "@/components/sidebar/sidebar-ui";
import { getBatchExportContent } from "@/notes/export-actions";
import { handleDeleteManyNotes } from "@/notes/note-actions";
import { noteStore, stateStore } from "@/state/state";
import { SIDEBAR_ALL_NOTES_LIMIT } from "@/utils/constants";
import { confirmWithDialog, rendererLogger } from "@/utils/helpers";
import { useDialog } from "@/utils/registry";
import { showToast } from "@/utils/toast";
import { requireElement } from "@/utils/ui";
import type { Id } from "@shared/schemas/note-schema";
import type { ExportRequest } from "@shared/schemas/request-schema";
import { MAX_CHARACTERS } from "@shared/shared-constants";
import { generateHTML, generateText } from "@tiptap/core";

let selectionUpdatePending = false;

function setSelectionMode(enabled: boolean) {
  const prevSelectedIds = stateStore.get("selectedIds");
  const nextSelectedIds = enabled ? new Set<Id>(prevSelectedIds) : new Set<Id>();
  stateStore.setState({
    selectionMode: enabled,
    selectedIds: nextSelectedIds,
  });
}

function selectAllVisibleNotes() {
  const visibleIds = noteStore.get("visibleIds");
  const selectedIds = new Set(visibleIds.slice(0, SIDEBAR_ALL_NOTES_LIMIT));
  const selectionMode = true;
  stateStore.setState({
    selectedIds,
    selectionMode,
  });
}

function addToSelection(id: Id) {
  const prevSelectedIds = stateStore.get("selectedIds");
  const nextSelectedIds = new Set(prevSelectedIds);
  if (nextSelectedIds.has(id)) {
    nextSelectedIds.delete(id);
  } else {
    nextSelectedIds.add(id);
  }
  const selectionMode = nextSelectedIds.size > 0;
  stateStore.setState({
    selectedIds: nextSelectedIds,
    selectionMode,
  });
}

async function copyMarkdownSelection(selectedIds: Id[]) {
  if (!Array.isArray(selectedIds) || selectedIds.length === 0) return;
  const { notes, noteIndex } = noteStore.getState();
  const allSelected =
    selectedIds.length === notes.length && selectedIds.every((id) => noteIndex.has(id));
  const result = allSelected ? await getAllBackup() : await getManyById(selectedIds);
  if (!result.success) {
    rendererLogger.appError(
      "[getAllBackup | getManyById]: Failed to get notes by id:",
      result.error,
    );
    showToast(["Failed to copy to clipboard", "An error occurred"].join("\n"), { type: "error" });
    return;
  }
  let clipboardLimit = 0;
  let truncated = false;
  const clipboardCandidates: string[] = [];
  const mdManager = getMarkdownManager();
  for (const data of result.data) {
    const md = mdManager.serialize(data.content);
    if (!md.trim()) continue;
    const separatorLength = clipboardCandidates.length > 0 ? 2 : 0;
    const addedLength = md.length + separatorLength;
    if (clipboardLimit + addedLength > MAX_CHARACTERS) {
      truncated = true;
      break;
    }
    clipboardCandidates.push(md);
    clipboardLimit += md.length;
  }
  if (clipboardCandidates.length === 0) {
    showToast(["Failed to copy to clipboard", "Note is too long"].join("\n"), { type: "error" });
    return;
  }
  try {
    const markdown = clipboardCandidates.join("\n\n");
    await navigator.clipboard.writeText(markdown);
    if (truncated) {
      showToast(
        [
          "Copied to clipboard",
          `Only first ${clipboardCandidates.length} notes copied (size limit reached)`,
        ].join("\n"),
        { type: "info" },
      );
    } else {
      showToast("Copied to clipboard", { type: "info" });
    }
  } catch (error) {
    showToast(["Failed to copy to clipboard", "An error occurred"].join("\n"), { type: "error" });
    rendererLogger.appError("[copyMarkdownSelection]: Failed to copy markdown:", error);
  }
}

async function copyRichTextSelection(selectedIds: Id[]) {
  if (!Array.isArray(selectedIds) || selectedIds.length === 0) return;
  const { notes, noteIndex } = noteStore.getState();
  const allSelected =
    selectedIds.length === notes.length && selectedIds.every((id) => noteIndex.has(id));
  const result = allSelected ? await getAllBackup() : await getManyById(selectedIds);
  if (!result.success) {
    rendererLogger.appError(
      "[getAllBackup | getManyById]: Failed to get notes by id:",
      result.error,
    );
    showToast(["Failed to copy to clipboard", "An error occurred"].join("\n"), { type: "error" });
    return;
  }
  let clipboardLimit = 0;
  let truncated = false;
  const clipboardCandidates: { html: string; text: string }[] = [];
  const extensions = getCachedEditorExtensions();
  for (const data of result.data) {
    const text = generateText(data.content, extensions).trim();
    if (!text.trim()) continue;
    const separatorLength = clipboardCandidates.length > 0 ? 2 : 0;
    const addedLength = text.length + separatorLength;
    if (clipboardLimit + addedLength > MAX_CHARACTERS) {
      truncated = true;
      break;
    }
    clipboardLimit += text.length;
    clipboardCandidates.push({
      html: generateHTML(data.content, extensions),
      text,
    });
  }
  if (clipboardCandidates.length === 0) {
    showToast(["Failed to copy to clipboard", "Note is too long"].join("\n"), { type: "error" });
    return;
  }
  try {
    const html = clipboardCandidates.map((item) => item.html).join("\n<hr>\n");
    const plain = clipboardCandidates.map((item) => item.text).join("\n\n");
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      }),
    ]);
    if (truncated) {
      showToast(`Only first ${clipboardCandidates.length} notes copied (size limit reached)`, {
        type: "info",
      });
    } else {
      showToast("Copied to clipboard", { type: "info" });
    }
  } catch (error) {
    showToast(["Failed to copy to clipboard", "An error occurred"].join("\n"), { type: "error" });
    rendererLogger.appError("[copyMarkdownSelection]: Failed to copy markdown:", error);
  }
}

async function exportSelection(selectedIds: Id[], extension: ExportRequest["extension"]) {
  if (!Array.isArray(selectedIds) || selectedIds.length === 0) return;
  const exportResult = await getManyById(selectedIds);
  if (!exportResult.success) {
    rendererLogger.appError(
      "[exportSelection -> getManyById]: Failed to get notes by id:",
      exportResult.error,
    );
    showToast("Failed to export selection", { type: "error" });
    return;
  }
  const exportContent = await getBatchExportContent(exportResult.data, extension);
  if (!exportContent.success) {
    rendererLogger.appError(
      "[exportSelection -> getBatchExportContent]: Failed to get export format",
      exportContent.error,
    );
    showToast("Failed to export selection", { type: "error" });
    return;
  }
  const result = await exportManyNotes(exportContent.data);
  if (!result.success) {
    const error = result.error;
    switch (error) {
      case "CANCELLED_OPERATION":
        rendererLogger.devLog("[exportSelection]: Cancelled Operation");
        return;
      default:
        rendererLogger.appError("[exportSelection]: Failed to write file:", result.error);
        showToast("Failed to export notes", { type: "error" });
        return;
    }
  }
  showToast(`Exported ${result.data.length} files to .${extension}`, { type: "info" });
}

async function pinSelection(selectedIds: Id[]) {
  if (!Array.isArray(selectedIds) || selectedIds.length === 0) return;
  const pinned = await pinMany(selectedIds);
  if (!pinned.success) {
    rendererLogger.appError("[pinSelection -> pinMany]: Failed to toggle pin:", pinned.error);
    showToast("Failed to pin selection", { type: "error" });
    return;
  }
  const selectedIdSet = new Set(selectedIds);
  noteStore.setState((state) => {
    const noteIndex = new Map(state.noteIndex);
    const notes = state.notes.map((note) => {
      if (!selectedIdSet.has(note.id)) return note;
      const updatedNote = { ...note, pinned: !note.pinned };
      noteIndex.set(updatedNote.id, updatedNote);
      return updatedNote;
    });
    return {
      ...state,
      notes: notes,
      noteIndex: noteIndex,
    };
  });
  updateSelectionUI({
    selectedIds: selectedIdSet,
    selectionMode: stateStore.get("selectionMode"),
  });
}

async function deleteSelection(ids: Id[]) {
  const { deleteDialog } = useDialog("deleteDialog");
  if (!Array.isArray(ids) || ids.length === 0) return;
  const confirmed = await confirmWithDialog(
    deleteDialog,
    requireElement<HTMLSpanElement>(".delete-dialog-title", deleteDialog),
    ids.length === 1 ? "Delete this note?" : `Delete ${ids.length} notes?`,
  );
  if (!confirmed) return;
  const idsToDelete = new Set(ids);
  await handleDeleteManyNotes(ids);
  const nextSelectedIds = stateStore.get("selectedIds").difference(idsToDelete);
  const nextSelectionMode = nextSelectedIds.size === 0 ? false : true;
  stateStore.setState({
    selectedIds: nextSelectedIds,
    selectionMode: nextSelectionMode,
  });
}

function updateSelection() {
  if (selectionUpdatePending) return;
  selectionUpdatePending = true;
  queueMicrotask(() => {
    selectionUpdatePending = false;
    const next = stateStore.getState();
    updateSelectionUI(next);
  });
}

export {
  addToSelection,
  copyMarkdownSelection,
  copyRichTextSelection,
  deleteSelection,
  exportSelection,
  pinSelection,
  selectAllVisibleNotes,
  setSelectionMode,
  updateSelection,
};
