import type { EditorEventStrings } from "@/api/event-emitter";
import type { SettingEventStrings } from "@/settings/settings-commands";
import type { EXPORT_LABELS, NOTE_SECTION, SYSTEM_TAGS } from "@/utils/constants";
import type { APP_ICONS } from "@/utils/icons";
import type { WorkerErrorCode } from "@shared/errors";
import type { Id, NoteListItem, SearchResult } from "@shared/schemas/note-schema";
import type { AppSettings } from "@shared/schemas/store-schema";
import type { AppEvent } from "@shared/shared-types";
import type { Editor } from "@tiptap/core";

type WorkerSuccess<T> = {
  success: true;
  data: T;
};

interface WorkerRequest<T> {
  id: string;
  payload: T;
}

type WorkerFailure<E = WorkerErrorCode> = {
  success: false;
  error: E;
};

type WorkerResult<T, E = WorkerErrorCode> = WorkerSuccess<T> | WorkerFailure<E>;

type Action = {
  action: AppEvent;
  icon: AppIcons;
};

type Divider = {
  type: "divider";
};

type ToolbarItem = Action | Divider;

type ActionMap = Record<string, ToolbarItem>;

type ImageCompressionPayload = {
  buffer: ArrayBuffer;
  mimeType: string;
  maxWidth: number;
  quality: number;
};

type SidebarParams = {
  visibleNotes: readonly NoteListItem[];
  activeId: Id | null;
  activeTag?: string | null;
  display: AppSettings["note_item_display"];
};

type SnippetGenParams = {
  item: HTMLDivElement;
  note: NoteListItem;
  snippets: Record<Id, string>;
};

type SelectionParams = {
  selectionMode: boolean;
  selectedIds: Set<Id>;
};

type ActiveStateParams = {
  buttonElements: Map<string, HTMLButtonElement>;
  actions: ActionMap;
  editor: Editor;
};

type NoteSection = (typeof NOTE_SECTION)[number];

type ActionEntry<Section extends string, Key> = {
  title: string;
  section: Section;
  commandKey: Key;
  isActive: boolean;
};

type QuickSwitchFullTextItem = {
  id: Id;
  title: string;
  snippet: string;
  rank: number;
  section: "fulltext";
};

type ImageItem = { title: string; hash: string; section: "images" };

type QuickSwitchDisplayCommand =
  ActionEntry<"command", EditorEventStrings> | ActionEntry<"setting", SettingEventStrings>;

type TaskSummary = { completed: number; total: number; openTitles: string[] };

type NoteSectionBadge = Pick<NoteListItem, "id" | "title"> & {
  section: NoteSection;
  tasks?: TaskSummary;
};

type WikilinkSectionBadge = { id: Id | null; title: string; section: "wikilink" };

type TagSectionBadge = {
  title: string;
  section: "tag";
  count: number;
  isActive?: boolean;
};

type CreateSectionBadge = { title: string; section: "create" };

type QuickSwitchDisplayBadge =
  | NoteSectionBadge
  | WikilinkSectionBadge
  | CreateSectionBadge
  | QuickSwitchDisplayCommand
  | TagSectionBadge
  | QuickSwitchFullTextItem
  | ImageItem;

type Sections = QuickSwitchDisplayBadge["section"];

type AppIcons = keyof typeof APP_ICONS;

type FilterMode = "recent" | "tag";

type MappedMatches = Omit<SearchResult, "search_match"> & {
  snippet: string;
};

type ExportFormat = keyof typeof EXPORT_LABELS;

type ShortcutToken = "mod" | "shift" | "alt" | "enter" | "backspace" | "tab";

type SystemTag = `_${string}`;

type KnownSystemTag = (typeof SYSTEM_TAGS)[keyof typeof SYSTEM_TAGS];

export type {
  Action,
  ActionMap,
  ActiveStateParams,
  AppIcons,
  CreateSectionBadge,
  ExportFormat,
  FilterMode,
  ImageCompressionPayload,
  ImageItem,
  KnownSystemTag,
  MappedMatches,
  NoteSection,
  NoteSectionBadge,
  QuickSwitchDisplayBadge,
  QuickSwitchFullTextItem,
  Sections,
  SelectionParams,
  ShortcutToken,
  SidebarParams,
  SnippetGenParams,
  SystemTag,
  TagSectionBadge,
  TaskSummary,
  ToolbarItem,
  WikilinkSectionBadge,
  WorkerRequest,
  WorkerResult,
};
