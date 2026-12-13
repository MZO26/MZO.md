import { IPC_CHANNELS } from "@electron/ipc/ipc-channels";
import type { ZoomAction } from "@shared/schemas/electron-schema";
import type { ImagePayload } from "@shared/schemas/image-schema";
import type {
  CreateNotePayload,
  Id,
  NoteMenuPayload,
  SearchQuery,
  UpdateNotePayload,
} from "@shared/schemas/note-schema";
import type {
  ExportManyRequest,
  ExportRequest,
  FilePathRequest,
} from "@shared/schemas/request-schema";
import type { AppSettings, Theme } from "@shared/schemas/store-schema";
import type { MenuType, TableAction, ValueOf } from "@shared/shared-types";
import { ipcRenderer, webUtils, type IpcRendererEvent } from "electron";
import type { Url } from "url";

function subscribe<A extends unknown[]>(
  channel: ValueOf<typeof IPC_CHANNELS>,
  callback: (...args: A) => void,
): () => void {
  const listener = (_e: IpcRendererEvent, ...args: A) => {
    callback(...args);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const envAPI = {
  platform: process.platform,
  isMac: process.platform === "darwin",
};

const electronAPI = {
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  writeLog: (...args: unknown[]) => ipcRenderer.send(IPC_CHANNELS.WRITE_LOG, args),
  setTheme: (theme: Theme, focus?: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_THEME, theme, focus),
  windowPin: () => ipcRenderer.invoke(IPC_CHANNELS.APP_PIN),
  imageWriteMany: (payload: ImagePayload[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.WRITE_IMAGE, payload),
  onThemeChanged: (callback: (resolvedTheme: Extract<Theme, "dark" | "light">) => void) => {
    subscribe(IPC_CHANNELS.THEME_CHANGED, callback);
  },
  showContextMenu: (type: MenuType, payload?: NoteMenuPayload) =>
    ipcRenderer.send(IPC_CHANNELS.SHOW_CONTEXT_MENU, type, payload),
  onTriggerTableAction: (callback: (action: TableAction) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_TABLE_ACTION, callback);
  },
  onRequestFlush: (callback: () => void) => subscribe(IPC_CHANNELS.REQUEST_FLUSH, () => callback()),
  confirmFlush: () => ipcRenderer.send(IPC_CHANNELS.CONFIRM_FLUSH),
  zoom: (action: ZoomAction) => ipcRenderer.invoke(IPC_CHANNELS.APP_ZOOM, action),
  openExternal: (url: Url) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_EXTERNAL, url),
  openAppPath: () => ipcRenderer.invoke(IPC_CHANNELS.OPEN_APP_PATH),
  copyMcpConfig: (allowAll: boolean) => ipcRenderer.invoke(IPC_CHANNELS.COPY_MCP_CONFIG, allowAll),
};

const noteAPI = {
  getPendingOpen: () => ipcRenderer.invoke(IPC_CHANNELS.GET_PENDING_OPEN),
  search: (query: SearchQuery) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_SEARCH, query),
  getAll: () => ipcRenderer.invoke(IPC_CHANNELS.GET_ALL_NOTES),
  getAllBackup: () => ipcRenderer.invoke(IPC_CHANNELS.GET_ALL_NOTES_BACKUP),
  create: (payload: CreateNotePayload) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_CREATE, payload),
  createMany: (payload: CreateNotePayload[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.NOTE_CREATE_MANY, payload),
  update: (payload: UpdateNotePayload, options: { flush?: boolean } = {}) =>
    ipcRenderer.invoke(IPC_CHANNELS.NOTE_UPDATE, payload, options),
  delete: (id: Id) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_DELETE, id),
  deleteMany: (ids: Id[]) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_DELETE_MANY, ids),
  noteExport: (payload: ExportRequest) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_EXPORT, payload),
  noteExportMany: (payload: ExportManyRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.NOTE_EXPORT_MANY, payload),
  noteImport: (payload: FilePathRequest) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_IMPORT, payload),
  onTriggerExport: (callback: (ids: Id[], extension: ExportRequest["extension"]) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_EXPORT, callback);
  },
  onTriggerOpenNoteUri: (callback: (id: Id) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_OPEN_NOTE_URI, callback);
  },
  onTriggerCopyNoteUri: (callback: (ids: Id[]) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_COPY_NOTE_URI, callback);
  },
  onTriggerCopyRichText: (callback: (ids: Id[]) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_COPY_RICH_TEXT, callback);
  },
  onTriggerCopyMarkdown: (callback: (ids: Id[]) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_COPY_MARKDOWN, callback);
  },
  onTriggerDelete: (callback: (ids: Id[]) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_DELETE, callback);
  },
  onTriggerDuplicate: (callback: (id: Id) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_DUPLICATE, callback);
  },
  onTriggerPin: (callback: (ids: Id[]) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_PIN, callback);
  },
  onTriggerSelect: (callback: (ids: Id[]) => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_SELECT, callback);
  },
  onTriggerCopySelectionRichText: (callback: () => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_COPY_SELECTION_RICH_TEXT, callback);
  },
  onTriggerCopySelectionMarkdown: (callback: () => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_COPY_SELECTION_MARKDOWN, callback);
  },
  onTriggerExtractToNote: (callback: () => void) => {
    subscribe(IPC_CHANNELS.TRIGGER_EXTRACT_SELECTION, callback);
  },
  getRelatedNotes: (id: Id) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_GET_RELATED_NOTES, id),
  getSuggestedTag: (id: Id) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_GET_SUGGESTED_TAG, id),
  getUsedImages: (id: Id) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_GET_USED_IMAGES, id),
  getNotesWithImages: () => ipcRenderer.invoke(IPC_CHANNELS.NOTE_GET_NOTES_WITH_IMAGES),
  getById: (id: Id) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_GET_BY_ID, id),
  getManyById: (ids: Id[]) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_GET_MANY_BY_ID, ids),
  pin: (id: Id) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_PIN, id),
  pinMany: (ids: Id[]) => ipcRenderer.invoke(IPC_CHANNELS.NOTE_PIN_MANY, ids),
  databaseBackup: () => ipcRenderer.invoke(IPC_CHANNELS.DB_BACKUP),
  databaseBackupRestore: () => ipcRenderer.invoke(IPC_CHANNELS.DB_BACKUP_RESTORE),
};

const storeAPI = {
  getAllSettings: () => ipcRenderer.invoke(IPC_CHANNELS.GET_ALL_SETTINGS),
  setSettings: (settings: Partial<Readonly<AppSettings>>) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_SETTING, settings),
};

export { electronAPI, envAPI, noteAPI, storeAPI };
