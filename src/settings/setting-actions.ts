import {
  copyMcpConfig,
  databaseBackup,
  databaseBackupRestore,
  exportManyNotes,
  getAllBackup,
  openAppPath,
  setSettings,
  setTheme,
} from "@/api/api";
import { triggerSingleExport } from "@/components/sidebar/sidebar-triggers";
import { getBatchExportContent } from "@/notes/export-actions";
import { handleCreateWelcomeNote, handleSelectNote } from "@/notes/note-actions";
import { createWelcomeNote } from "@/notes/welcome-note";
import {
  BACKUP_LABELS,
  CODE_THEME_MAP,
  EDITOR_WIDTH_LABELS,
  EXPORT_LABELS,
  THEME_MAP,
} from "@/utils/constants";
import { rendererLogger } from "@/utils/helpers";
import { useCore } from "@/utils/registry";
import { isFocusActive } from "@/utils/shortcuts";
import { showToast } from "@/utils/toast";
import type { ExportFormat } from "@/utils/types";
import { AppErrorCode } from "@shared/errors";
import type { Id } from "@shared/schemas/note-schema";
import type {
  AppSettings,
  CodeTheme,
  FontFamily,
  FontSize,
  HighlightTheme,
  LineHeight,
  NoteItemDisplay,
  Theme,
} from "@shared/schemas/store-schema";
import type { EDITOR_WIDTH } from "@shared/shared-constants";
import type { ResolvedTheme, Result } from "@shared/shared-types";
import { localStore, noteStore, settingsStore, stateStore } from "@shared/state";

const THEME_VALUES = ["system", "light", "light_warm", "dark", "dark_warm"] as const;

const CODE_THEME_VALUES = ["focus", "balanced", "colorless"] as const;

const HIGHLIGHT_THEME_VALUES = ["context", "insight", "action"] as const;

const FONT_FAMILY_VALUES = ["system", "arial", "serif"] as const;

const FONT_SIZE_VALUES = ["16", "18", "20"] as const;

const LINE_HEIGHT_VALUES = ["1.4", "1.5", "1.6"] as const;

const NOTE_ITEM_DISPLAY_VALUES = ["preview", "minimal"] as const;

const EXPORT_FORMATS = ["markdown", "text", "html", "pdf"] as const;

const EXPORT_KEYS = EXPORT_FORMATS.map((f) => `setting:export-${f}`);

function isValid<T extends readonly string[]>(value: unknown, validValues: T): value is T[number] {
  return typeof value === "string" && validValues.includes(value);
}

function exportCommand(format: ExportFormat) {
  return {
    run: async () => {
      const activeId = stateStore.get("activeId") as Id | null;
      if (!activeId) return;
      await triggerSingleExport(activeId, format);
    },
    isActive: () => false,
    label: EXPORT_LABELS[format],
  };
}

function backupFileCommand(format: ExportFormat) {
  return {
    run: async () => await backupFiles(format),
    isActive: () => false,
    label: BACKUP_LABELS[format],
  };
}

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

function resolveTheme(theme: Theme): ResolvedTheme {
  return theme === "system" ? (darkQuery.matches ? "dark" : "light") : THEME_MAP[theme];
}

async function applyAppTheme(
  preference: Theme,
): Promise<Result<{ theme: Theme; codeTheme: CodeTheme }>> {
  const result = await setTheme(preference, isFocusActive());
  if (!result.success) {
    rendererLogger.appError("[applyAppTheme]: Failed to apply theme:", result.error);
    if (!document.documentElement.dataset["theme"]) {
      const fallbackTheme = resolveTheme(preference);
      const codePreference = settingsStore.get("code_theme");
      document.documentElement.dataset["theme"] = fallbackTheme;
      document.documentElement.dataset["codetheme"] = CODE_THEME_MAP[codePreference][fallbackTheme];
    }
    return result;
  }
  document.documentElement.dataset["theme"] = result.data;
  const codePreference = settingsStore.get("code_theme");
  const resolvedTheme = resolveTheme(preference);
  const codeTheme = CODE_THEME_MAP[codePreference][resolvedTheme];
  document.documentElement.dataset["codetheme"] = codeTheme;
  return {
    success: true,
    data: { theme: preference, codeTheme: codePreference },
  };
}

async function updateTheme(newTheme: Theme) {
  if (!isValid(newTheme, THEME_VALUES)) return;
  const result = await applyAppTheme(newTheme);
  if (!result.success) {
    rendererLogger.appError("[applyAppTheme]: Failed to apply theme", result.error);
    showToast("Failed to apply theme. Please try again.", { type: "error" });
    return;
  }
  await handleUpdateSettings({
    theme: result.data.theme,
    code_theme: result.data.codeTheme,
  });
}

async function updateCodeTheme(newTheme: CodeTheme) {
  if (!isValid(newTheme, CODE_THEME_VALUES)) return;
  const resolvedTheme = resolveTheme(settingsStore.get("theme"));
  rendererLogger.devLog(resolvedTheme);
  const mappedCodeTheme = CODE_THEME_MAP[newTheme][resolvedTheme];
  document.documentElement.dataset["codetheme"] = mappedCodeTheme;
  await handleUpdateSettings({ code_theme: newTheme });
}

async function updateHighlightTheme(newTheme: HighlightTheme) {
  if (!isValid(newTheme, HIGHLIGHT_THEME_VALUES)) return;
  document.documentElement.setAttribute("data-highlight", newTheme);
  await handleUpdateSettings({
    highlight: newTheme,
  });
}

async function updateFontFamily(newValue: FontFamily) {
  if (!isValid(newValue, FONT_FAMILY_VALUES)) return;
  const { editorWrapper } = useCore("editorWrapper");
  editorWrapper.style.setProperty("--editor-font-family", newValue);
  editorWrapper.setAttribute("data-font-family", newValue);
  await handleUpdateSettings({ font_family: newValue });
}

async function updateFontSize(newValue: FontSize) {
  if (!isValid(newValue, FONT_SIZE_VALUES)) return;
  let current = Number(newValue);
  current = Math.max(16, Math.min(current, 20));
  const strCurrent = String(current);
  const { editorWrapper } = useCore("editorWrapper");
  editorWrapper.style.setProperty("--editor-font-size", `${strCurrent}px`);
  editorWrapper.setAttribute("data-font-size", strCurrent);
  await handleUpdateSettings({ font_size: newValue });
}

async function updateLineHeight(newValue: LineHeight) {
  if (!isValid(newValue, LINE_HEIGHT_VALUES)) return;
  let current = Number(newValue);
  current = Math.max(1.4, Math.min(current, 1.6));
  const strCurrent = String(current);
  const { editorWrapper } = useCore("editorWrapper");
  editorWrapper.style.setProperty("--editor-line-height", strCurrent);
  editorWrapper.setAttribute("data-line-height", strCurrent);
  await handleUpdateSettings({ line_height: newValue });
}

async function updateNoteListItemDisplay(newValue: NoteItemDisplay) {
  if (!isValid(newValue, NOTE_ITEM_DISPLAY_VALUES)) return;
  const { sidebar } = useCore("sidebar");
  sidebar.setAttribute("data-noteItem", newValue);
  await handleUpdateSettings({ note_item_display: newValue });
}

async function updateSpellcheck(newValue: boolean) {
  const { editor } = useCore("editor");
  const enabled = newValue === true;
  editor.view.dom.spellcheck = enabled;
  editor.commands.focus();
  await handleUpdateSettings({ spellcheck: enabled });
}

async function backupFiles(format: ExportFormat) {
  const exportResult = await getAllBackup();
  if (!exportResult.success) {
    rendererLogger.appError(
      "[backupFiles -> getAllBackup]: Failed to get notes for backup:",
      exportResult.error,
    );
    return;
  }
  const exportContent = await getBatchExportContent(exportResult.data, format);
  if (!exportContent.success) {
    rendererLogger.appError(
      "[backupFiles -> getBatchExportContent]: Failed to get export format",
      exportContent.error,
    );
    return;
  }
  if (exportResult.data.length === 0) return;
  const result = await exportManyNotes(exportContent.data);
  if (!result.success) {
    if (result.error === AppErrorCode.CancelledOperation) return;
    rendererLogger.appError("[backupFiles -> exportManyNotes]: Export failed: ", result.error);
    return;
  }
  showToast(`Exported ${result.data.length} files to .${format}`);
}

async function backupDb() {
  const dbBackup = await databaseBackup();
  if (!dbBackup.success) {
    rendererLogger.appError("[Backup-db]: Failed to backup db:", dbBackup.error);
    showToast("Failed to save Backup", { type: "error" });
    return;
  }
  showToast("Backup saved", { type: "success" });
}

async function restoreDbBackup() {
  const restore = await databaseBackupRestore();
  if (!restore.success) {
    rendererLogger.appError("[Backup-db-restore]: Failed to restore db:", restore.error);
    showToast("Failed to restore Backup", { type: "error" });
    return;
  }
  showToast("Backup restored", { type: "success" });
}

async function openPath() {
  const open = await openAppPath();
  if (!open.success) {
    rendererLogger.appError("[Open-path]: Failed to open app path:", open.error);
    showToast("Failed to open app path", { type: "error" });
    return;
  }
}

async function copyConfig(allowAll: boolean) {
  const config = await copyMcpConfig(allowAll);
  if (!config.success) {
    rendererLogger.appError("[Open-path]: Failed to open app path:", config.error);
    showToast("Failed to copy mcp config", { type: "error" });
    return;
  }
  const msg = allowAll
    ? "MCP config copied (All notes).\nTag notes with 'private' to hide them."
    : "MCP config copied (Restricted).\nTag notes with 'mcp' to expose them.";
  showToast(msg, { type: "info", duration: 5000 });
}

function setEditorWidth(width: (typeof EDITOR_WIDTH)[number]) {
  return {
    run: () => {
      const { appContainer } = useCore("appContainer");
      localStore.setState({ editorWidth: width });
      appContainer.setAttribute("data-width", width);
    },
    isActive: () => localStore.get("editorWidth") === width,
    label: EDITOR_WIDTH_LABELS[width],
  };
}

function setFocusMode(focus: boolean) {
  const { appContainer } = useCore("appContainer");
  appContainer.classList.toggle("focus", focus);
}

function setToolbarCollapsed(collapsed: boolean) {
  const { appContainer } = useCore("appContainer");
  appContainer.classList.toggle("toolbar-collapsed", collapsed);
}

async function applySettings(settings: Readonly<AppSettings>) {
  const { editor, sidebar, editorWrapper, appContainer } = useCore(
    "editor",
    "sidebar",
    "editorWrapper",
    "appContainer",
  );
  await applyAppTheme(settings["theme"]);
  document.documentElement.setAttribute("data-highlight", settings["highlight"]);
  sidebar.setAttribute("data-noteItem", settings["note_item_display"]);
  editorWrapper.style.setProperty("--editor-font-family", settings["font_family"]);
  editorWrapper.setAttribute("data-font-family", settings["font_family"]);
  editorWrapper.style.setProperty("--editor-line-height", settings["line_height"]);
  editorWrapper.setAttribute("data-font-size", settings["font_size"]);
  editorWrapper.style.setProperty("--editor-font-size", `${String(settings["font_size"])}px`);
  editorWrapper.setAttribute("data-line-height", settings["line_height"]);
  editor.view.dom.spellcheck = settings["spellcheck"] === true;
  appContainer.setAttribute("data-width", localStore.get("editorWidth") ?? "normal");
}

async function handleUpdateSettings(settings: Partial<Readonly<AppSettings>>) {
  const result = await setSettings(settings);
  if (!result.success) {
    rendererLogger.appError("[handleUpdateSettings]: Failed to update settings:", result.error);
    showToast("Failed to update settings", { type: "error" });
    return;
  }
  rendererLogger.devLog("New settings update:", settings);
  settingsStore.setState(settings);
}

async function handleOpenWelcomeNote() {
  const note = createWelcomeNote();
  const normalized = note.title.toLowerCase();
  const existing = noteStore.get("notes").find((n) => n.title.toLowerCase() === normalized);
  const id = existing?.id ?? (await handleCreateWelcomeNote(note));
  if (!id) return;
  await handleSelectNote(id);
}

export {
  applySettings,
  backupDb,
  backupFileCommand,
  copyConfig,
  EXPORT_KEYS,
  exportCommand,
  handleOpenWelcomeNote,
  handleUpdateSettings,
  openPath,
  resolveTheme,
  restoreDbBackup,
  setEditorWidth,
  setFocusMode,
  setToolbarCollapsed,
  updateCodeTheme,
  updateFontFamily,
  updateFontSize,
  updateHighlightTheme,
  updateLineHeight,
  updateNoteListItemDisplay,
  updateSpellcheck,
  updateTheme,
};
