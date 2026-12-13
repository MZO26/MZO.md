import type { AppErrorCode } from "@shared/errors";
import type { Url, ZoomAction } from "@shared/schemas/electron-schema";
import type { ImagePayload } from "@shared/schemas/image-schema";
import type {
  CreateNotePayload,
  Id,
  Note,
  NoteListItem,
  NoteMenuPayload,
  RelatedNotes,
  SearchQuery,
  SearchResult,
  UpdateNotePayload,
} from "@shared/schemas/note-schema";
import type { ExportRequest, FilePathRequest, ImportRequest } from "@shared/schemas/request-schema";
import type { AppSettings, Theme } from "@shared/schemas/store-schema";
import type {
  ALLOWED_IMPORT_EXTENSIONS,
  APP_EVENTS,
  EDITOR_EVENTS,
  MENU_TYPES,
  SETTING_EVENTS,
  TABLE_ACTIONS,
} from "@shared/shared-constants";
import type { Editor } from "@tiptap/core";

interface EnvAPI {
  platform: "darwin" | "win32" | "linux";
  isMac: boolean;
}
interface ElectronAPI {
  getPathForFile: (file: File) => string;
  writeLog: (...args: unknown[]) => void;
  setTheme: (theme: Theme, focus?: boolean) => Promise<Result<Exclude<Theme, "system">>>;
  windowPin: () => Promise<Result<boolean>>;
  imageWriteMany: (payload: ImagePayload[]) => Promise<Result<string[]>>;
  onThemeChanged: (
    callback: (resolvedTheme: Extract<Theme, "dark" | "light">) => void,
  ) => () => void;
  showContextMenu: (menuType: MenuType, payload?: NoteMenuPayload) => void;
  onTriggerTableAction: (callback: (action: TableAction) => void) => void;
  onRequestFlush: (callback: () => void) => () => void;
  confirmFlush: () => void;
  zoom: (action: ZoomAction) => Promise<Result<number>>;
  openExternal: (url: Url) => Promise<Result<boolean>>;
  openAppPath: () => Promise<Result<boolean>>;
  copyMcpConfig: (allowAll: boolean) => Promise<Result<void>>;
}

interface NoteAPI {
  getPendingOpen: () => Promise<Result<Id | null>>;
  search: (query: SearchQuery) => Promise<Result<SearchResult[]>>;
  getAll: () => Promise<Result<readonly NoteListItem[]>>;
  getAllBackup: () => Promise<Result<readonly Note[]>>;
  getById: (id: Id) => Promise<Result<Readonly<Note>>>;
  getManyById: (ids: Id[]) => Promise<Result<readonly Note[]>>;
  create: (payload: CreateNotePayload) => Promise<Result<NoteListItem>>;
  createMany: (payload: CreateNotePayload[]) => Promise<Result<readonly NoteListItem[]>>;
  update: (
    payload: UpdateNotePayload,
    options: { flush?: boolean },
  ) => Promise<Result<NoteListItem>>;
  delete: (id: Id) => Promise<Result<void>>;
  deleteMany: (ids: Id[]) => Promise<Result<void>>;
  noteExport: (payload: ExportRequest) => Promise<Result<ExportRequest>>;
  onTriggerExport: (
    callback: (ids: Id[], extension: ExportRequest["extension"]) => Promise<void>,
  ) => () => void;
  onTriggerOpenNoteUri: (callback: (id: Id) => Promise<void>) => () => void;
  onTriggerCopyRichText: (callback: (ids: Id[]) => Promise<void>) => () => void;
  onTriggerCopyMarkdown: (callback: (ids: Id[]) => Promise<void>) => () => void;
  noteExportMany: (payload: ExportRequest[]) => Promise<Result<ExportRequest[]>>;
  noteImport: (
    payload: FilePathRequest,
  ) => Promise<Result<{ data: ImportRequest[]; stats: ImportStats }>>;
  onTriggerDelete: (callback: (ids: Id[]) => Promise<void>) => () => void;
  onTriggerDuplicate: (callback: (id: Id) => Promise<void>) => () => void;
  onTriggerPin: (callback: (ids: Id[]) => Promise<void>) => () => void;
  onTriggerSelect: (callback: (ids: Id[]) => void) => () => void;
  onTriggerCopySelectionRichText: (callback: () => Promise<void>) => () => void;
  onTriggerCopySelectionMarkdown: (callback: () => Promise<void>) => () => void;
  onTriggerCopyNoteUri: (callback: (ids: Id[]) => void) => () => void;
  onTriggerExtractToNote: (callback: () => Promise<void>) => () => void;
  getRelatedNotes: (id: Id) => Promise<Result<RelatedNotes[]>>;
  getSuggestedTag: (id: Id) => Promise<Result<string>>;
  getUsedImages: (id: Id) => Promise<Result<string[]>>;
  getNotesWithImages: () => Promise<Result<Id[]>>;
  pin: (id: Id) => Promise<Result<boolean>>;
  pinMany: (ids: Id[]) => Promise<Result<boolean>>;
  databaseBackup: () => Promise<Result<number>>;
  databaseBackupRestore: () => Promise<Result<void>>;
}
interface StoreAPI {
  getAllSettings: () => Promise<Result<Readonly<AppSettings>>>;
  setSettings: (settings: Partial<Readonly<AppSettings>>) => Promise<Result<Readonly<AppSettings>>>;
}

type LogSource = "main" | "renderer";

type MenuType = (typeof MENU_TYPES)[number];

type LogArgs = [first: unknown, ...rest: unknown[]];

type ResolvedTheme = Extract<Theme, "light" | "dark">;

type TableAction = ValueOf<typeof TABLE_ACTIONS>;

type AppEvent = ValueOf<typeof APP_EVENTS> | ValueOf<typeof EDITOR_EVENTS>;

interface EditorCommands {
  run: (args: Editor) => boolean | Promise<boolean>;
  isActive?: (args: Editor) => boolean;
  isDisabled?: (args: Editor) => boolean;
  label: keyof typeof EDITOR_EVENTS;
}

interface SettingCommands {
  run: () => void | Promise<void>;
  isActive?: () => boolean;
  label: keyof typeof SETTING_EVENTS;
}

type Success<T> = {
  success: true;
  data: T;
};

type Failure<E = AppErrorCode> = {
  success: false;
  error: E;
};

type Result<T, E = AppErrorCode> = Success<T> | Failure<E>;

type ImportStats = {
  total: number;
  duplicates: number;
  errors: number;
};

type PDFAssets = { template: string; css: string };

type ImportExtension = (typeof ALLOWED_IMPORT_EXTENSIONS)[number];

type ValueOf<T> = T[keyof T];

export type {
  AppEvent,
  EditorCommands,
  ElectronAPI,
  EnvAPI,
  Failure,
  ImportExtension,
  ImportStats,
  LogArgs,
  LogSource,
  MenuType,
  NoteAPI,
  PDFAssets,
  ResolvedTheme,
  Result,
  SettingCommands,
  StoreAPI,
  TableAction,
  ValueOf,
};
