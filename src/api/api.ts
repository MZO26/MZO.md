import { rendererLogger } from "@/utils/helpers";
import { AppErrorCode } from "@shared/errors";
import type { Url, ZoomAction } from "@shared/schemas/electron-schema";
import type { ImagePayload } from "@shared/schemas/image-schema";
import type {
  CreateNotePayload,
  Id,
  Note,
  NoteListItem,
  RelatedNotes,
  SearchQuery,
  SearchResult,
  UpdateNotePayload,
} from "@shared/schemas/note-schema";
import type { ExportRequest, FilePathRequest, ImportRequest } from "@shared/schemas/request-schema";
import type { AppSettings, Theme } from "@shared/schemas/store-schema";
import type { ImportStats, Result } from "@shared/shared-types";

async function invoke<T>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
  return Promise.try(fn).catch((err: unknown): Result<T> => {
    rendererLogger.appError("[IPC Bridge Error]: ", err);
    return { success: false, error: AppErrorCode.UnknownError };
  });
}

async function search(query: SearchQuery): Promise<Result<SearchResult[]>> {
  return invoke(() => window.noteAPI.search(query));
}

async function getPendingOpen(): Promise<Result<Id | null>> {
  return invoke(() => window.noteAPI.getPendingOpen());
}

async function getAll(): Promise<Result<readonly NoteListItem[]>> {
  return invoke(() => window.noteAPI.getAll());
}

async function getAllBackup(): Promise<Result<readonly Note[]>> {
  return invoke(() => window.noteAPI.getAllBackup());
}

async function createNote(payload: CreateNotePayload): Promise<Result<NoteListItem>> {
  return invoke(() => window.noteAPI.create(payload));
}

async function createManyNotes(
  payload: CreateNotePayload[],
): Promise<Result<readonly NoteListItem[]>> {
  return invoke(() => window.noteAPI.createMany(payload));
}

async function updateNote(
  note: UpdateNotePayload,
  options: { flush?: boolean } = {},
): Promise<Result<NoteListItem>> {
  return invoke(() => window.noteAPI.update(note, options));
}

async function deleteNote(id: Id): Promise<Result<void>> {
  return invoke(() => window.noteAPI.delete(id));
}

async function deleteManyNotes(ids: Id[]): Promise<Result<void>> {
  return invoke(() => window.noteAPI.deleteMany(ids));
}

async function getNoteById(id: Id): Promise<Result<Readonly<Note>>> {
  return invoke(() => window.noteAPI.getById(id));
}

async function getManyById(ids: Id[]): Promise<Result<readonly Note[]>> {
  return invoke(() => window.noteAPI.getManyById(ids));
}

async function exportNote(payload: ExportRequest): Promise<Result<ExportRequest>> {
  return invoke(() => window.noteAPI.noteExport(payload));
}

async function exportManyNotes(payload: ExportRequest[]): Promise<Result<ExportRequest[]>> {
  return invoke(() => window.noteAPI.noteExportMany(payload));
}

async function importNote(
  payload: FilePathRequest,
): Promise<Result<{ data: ImportRequest[]; stats: ImportStats }>> {
  return invoke(() => window.noteAPI.noteImport(payload));
}

async function pin(id: Id): Promise<Result<boolean>> {
  return invoke(() => window.noteAPI.pin(id));
}

async function pinMany(ids: Id[]): Promise<Result<boolean>> {
  return invoke(() => window.noteAPI.pinMany(ids));
}

async function getRelatedNotes(id: Id): Promise<Result<RelatedNotes[]>> {
  return invoke(() => window.noteAPI.getRelatedNotes(id));
}

async function getSuggestedTag(id: Id): Promise<Result<string>> {
  return invoke(() => window.noteAPI.getSuggestedTag(id));
}

async function getUsedImages(id: Id): Promise<Result<string[]>> {
  return invoke(() => window.noteAPI.getUsedImages(id));
}

async function getNotesWithImages(): Promise<Result<Id[]>> {
  return invoke(() => window.noteAPI.getNotesWithImages());
}

async function databaseBackup(): Promise<Result<number>> {
  return invoke(() => window.noteAPI.databaseBackup());
}

async function databaseBackupRestore(): Promise<Result<void>> {
  return invoke(() => window.noteAPI.databaseBackupRestore());
}

async function getAllSettings(): Promise<Result<Readonly<AppSettings>>> {
  return invoke(() => window.storeAPI.getAllSettings());
}

async function setSettings(
  settings: Partial<Readonly<AppSettings>>,
): Promise<Result<Readonly<AppSettings>>> {
  return invoke(() => window.storeAPI.setSettings(settings));
}

async function setTheme(theme: Theme, focus?: boolean): Promise<Result<Exclude<Theme, "system">>> {
  return invoke(() => window.electronAPI.setTheme(theme, focus));
}

async function imageWriteMany(payload: ImagePayload[]): Promise<Result<string[]>> {
  return invoke(() => window.electronAPI.imageWriteMany(payload));
}

async function handleZoom(action: ZoomAction): Promise<Result<number>> {
  return invoke(() => window.electronAPI.zoom(action));
}

async function openExternal(url: Url): Promise<Result<boolean>> {
  return invoke(() => window.electronAPI.openExternal(url));
}

async function openAppPath(): Promise<Result<boolean>> {
  return invoke(() => window.electronAPI.openAppPath());
}

async function copyMcpConfig(allowAll: boolean): Promise<Result<void>> {
  return invoke(() => window.electronAPI.copyMcpConfig(allowAll));
}

async function pinWindow(): Promise<Result<boolean>> {
  return invoke(() => window.electronAPI.windowPin());
}

export {
  copyMcpConfig,
  createManyNotes,
  createNote,
  databaseBackup,
  databaseBackupRestore,
  deleteManyNotes,
  deleteNote,
  exportManyNotes,
  exportNote,
  getAll,
  getAllBackup,
  getAllSettings,
  getManyById,
  getNoteById,
  getNotesWithImages,
  getPendingOpen,
  getRelatedNotes,
  getSuggestedTag,
  getUsedImages,
  handleZoom,
  imageWriteMany,
  importNote,
  openAppPath,
  openExternal,
  pin,
  pinMany,
  pinWindow,
  search,
  setSettings,
  setTheme,
  updateNote,
};
