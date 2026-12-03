import { handleImportNote } from "@/notes/note-actions";
import { MAX_FILE_DROPS } from "@/utils/constants";
import { createAsyncHandler, getExtension } from "@/utils/helpers";
import { showToast } from "@/utils/toast";
import { createGlobalSpinner } from "@/utils/ui";
import type { FilePathRequest } from "@shared/schemas/request-schema";
import { ALLOWED_IMPORT_EXTENSIONS } from "@shared/shared-constants";
import type { ImportExtension } from "@shared/shared-types";

function isValidExtension(extension: unknown): extension is ImportExtension {
  return (
    typeof extension === "string" &&
    (ALLOWED_IMPORT_EXTENSIONS as readonly string[]).includes(extension)
  );
}

function setupSidebarFileDrop(sidebar: HTMLDivElement) {
  const setActive = (active: boolean) => {
    sidebar.classList.toggle("is-drop-target", active);
  };

  const hasFiles = (event: DragEvent) => {
    return event.dataTransfer?.types.includes("Files") ?? false;
  };

  const handleDragOver = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
    setActive(true);
  };

  const handleDragLeave = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const relatedTarget = event.relatedTarget;
    if (!(relatedTarget instanceof Node) || !sidebar.contains(relatedTarget)) {
      setActive(false);
    }
  };

  const handleDrop = createAsyncHandler(async (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setActive(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length > MAX_FILE_DROPS) {
      showToast(
        [
          "File Drop Limit Exceeded",
          `You can only drop up to ${MAX_FILE_DROPS} files at once.`,
        ].join("\n"),
        { type: "error" },
      );
      return;
    }
    const validFilePaths = new Set<string>();
    for (const file of files) {
      if (!isValidExtension(getExtension(file.name))) continue;
      const filePath = window.electronAPI.getPathForFile(file);
      if (filePath) validFilePaths.add(filePath);
    }
    if (validFilePaths.size === 0) return;
    const request: FilePathRequest = {
      source: "external",
      filePaths: Array.from(validFilePaths),
      checked: false,
    };
    const loading = createGlobalSpinner();
    await loading.wrap(() => handleImportNote(request));
  });

  sidebar.addEventListener("dragover", handleDragOver);
  sidebar.addEventListener("drop", handleDrop);
  sidebar.addEventListener("dragleave", handleDragLeave);
  return function unsubscribe() {
    sidebar.removeEventListener("dragover", handleDragOver);
    sidebar.removeEventListener("drop", handleDrop);
    sidebar.removeEventListener("dragleave", handleDragLeave);
  };
}

export { isValidExtension, setupSidebarFileDrop };
