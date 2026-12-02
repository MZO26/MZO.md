import type { MenuType, Notification, Url, ZoomAction } from "@shared/schemas/electron-schema";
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
import type {
  ExportContent,
  ExportRequest,
  FilePathRequest,
  ImportRequest,
} from "@shared/schemas/request-schema";
import type { AppSettings, Theme } from "@shared/schemas/store-schema";
import type { ImportStats, Result, TableAction } from "@shared/shared-types";

declare global {
  interface Window {
    env: {
      platform: "darwin" | "win32" | "linux";
      isMac: boolean;
    };
    electronAPI: {
      getPathForFile: (file: File) => string;
      showNotification: (
        title: Notification["title"],
        body: Notification["body"],
      ) => Promise<Result<void>>;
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
      openExternal: (url: Url) => Promise<Result<string | void>>;
      openAppPath: () => Promise<Result<boolean>>;
    };
    noteAPI: {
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
        options: { flush?: boolean } = {},
      ) => Promise<Result<NoteListItem>>;
      delete: (id: Id) => Promise<Result<void>>;
      deleteMany: (ids: Id[]) => Promise<Result<void>>;
      noteExport: (payload: ExportRequest) => Promise<Result<ExportRequest>>;
      onTriggerExport: (
        callback: (ids: Id[], extension: ExportContent["extension"]) => Promise<void>,
      ) => () => void;
      onTriggerOpenNoteUri: (callback: (id: Id) => Promise<void>) => () => void;
      onTriggerCopyRichText: (callback: (ids: Id[]) => Promise<void>) => () => void;
      onTriggerCopyMarkdown: (callback: (ids: Id[]) => Promise<void>) => () => void;
      noteExportMany: (payload: ExportContent[]) => Promise<Result<ExportContent[]>>;
      noteImport: (
        payload: FilePathRequest,
      ) => Promise<Result<{ data: ImportRequest[]; stats: ImportStats }>>;
      onTriggerDelete: (callback: (ids: Id[]) => Promise<void>) => () => void;
      onTriggerDuplicate: (callback: (id: Id) => Promise<void>) => () => void;
      onTriggerPin: (callback: (ids: Id[]) => Promise<void>) => () => void;
      onTriggerSelect: (callback: (ids: Id[]) => void) => () => void;
      onTriggerCopySelectionRichText: (callback: () => Promise<void>) => () => void;
      onTriggerCopySelectionMarkdown: (callback: () => Promise<void>) => () => void;
      onTriggerExtractToNote: (callback: () => Promise<void>) => () => void;
      getRelatedNotes: (id: Id) => Promise<Result<RelatedNotes[]>>;
      getUsedImages: (id: Id) => Promise<Result<string[]>>;
      pin: (id: Id) => Promise<Result<boolean>>;
      pinMany: (ids: Id[]) => Promise<Result<boolean>>;
      databaseBackup: () => Promise<Result<number>>;
      databaseBackupRestore: () => Promise<Result<void>>;
    };
    storeAPI: {
      getAllSettings: () => Promise<Result<Readonly<AppSettings>>>;
      setSettings: (
        settings: Partial<Readonly<AppSettings>>,
      ) => Promise<Result<Readonly<AppSettings>>>;
    };
  }
}
