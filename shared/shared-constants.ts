import type { AppSettings } from "@shared/schemas/store-schema";
import type { JSONContent } from "@tiptap/core";

const MAX_BYTES_FILE = 4 * 1024 * 1024;

const ONE_MINUTE = 60_000;

const IMAGE_SWEEP_TIMEOUT_MS = 5_000;

const MAX_CHARACTERS = 4_000_000;

const MAX_SEARCH_LENGTH = 100;

const MIN_SEARCH_LENGTH = 2;

const ALLOWED_PROTOCOLS = new Set(["https:", "http:", "appimg:"]);

const LOCALHOST_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const MENU_TYPES = ["note", "table"] as const;

const UNTITLED = "Untitled";

const EMPTY_DOC = {
  type: "doc" as const,
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
    },
  ],
} satisfies JSONContent;

const ALLOWED_IMPORT_EXTENSIONS = ["md", "html", "json", "txt"] as const;

const EDITOR_WIDTH = ["comfortable", "normal", "wide"] as const;

const TABLE_ACTIONS = {
  ADD_ROW_BEFORE: "table:add-row-before",
  ADD_ROW_AFTER: "table:add-row-after",
  ADD_COLUMN_BEFORE: "table:add-column-before",
  ADD_COLUMN_AFTER: "table:add-column-after",
  DELETE_ROW: "table:delete-row",
  DELETE_COLUMN: "table:delete-column",
  DELETE_TABLE: "table:delete-table",
} as const;

const APP_EVENTS = {
  TOGGLE_EDITOR_SEARCH: "app:toggle-editor-search",
  SYNC_EDITOR_SEARCH: "app:sync-editor-search",
  TOGGLE_QUICK_SWITCH: "app:toggle-quick-switch",
  TOGGLE_SIDEBAR: "app:toggle-sidebar",
  CREATE_NEW_NOTE: "app:create-new-note",
  CREATE_NEW_DAILY_NOTE: "app:create-new-daily-note",
  SAVE_NOTE: "app:save-note",
  APPLY_VIEW: "app:apply-view",
  HANDLE_WIKILINK_CLICK: "app:handle-wikilink-click",
  SET_SELECTION_MODE: "app:set-selection-mode",
  EXIT_SELECTION_MODE: "app:exit-selection-mode",
  DELETE_SELECTED: "app:delete-selected",
  SELECT_ALL_VISIBLE: "app:select-all-visible",
  REFRESH_TOOLBAR: "app:refresh-toolbar",
  UNSET_HOVER: "app:unset-hover",
  SET_EDITOR_WIDTH: "app:set-editor-width",
  TOGGLE_FOCUS_MODE: "app:toggle-focus-mode",
  TOGGLE_TOOLBAR: "app:toggle-toolbar",
} as const;

const EDITOR_EVENTS = {
  UNDO: "editor:undo",
  REDO: "editor:redo",
  BOLD: "editor:bold",
  ITALIC: "editor:italic",
  STRIKE: "editor:strike",
  UNDERLINE: "editor:underline",
  HIGHLIGHT: "editor:highlight",
  SUBSCRIPT: "editor:subscript",
  SUPERSCRIPT: "editor:superscript",
  HEADING_1: "editor:heading-1",
  HEADING_2: "editor:heading-2",
  HEADING_3: "editor:heading-3",
  BULLET_LIST: "editor:bullet-list",
  ORDERED_LIST: "editor:ordered-list",
  TASK_LIST: "editor:task-list",
  BLOCK_QUOTE: "editor:block-quote",
  CALLOUT_NOTE: "editor:callout-note",
  CALLOUT_TIP: "editor:callout-tip",
  CALLOUT_WARNING: "editor:callout-warning",
  CALLOUT_DANGER: "editor:callout-danger",
  CALLOUT_INFO: "editor:callout-info",
  INLINE_CODE: "editor:inline-code",
  CODE_BLOCK: "editor:code-block",
  MERMAID_BlOCK: "editor:mermaid-block",
  HORIZONTAL_RULE: "editor:horizontal-rule",
  LINK: "editor:link",
  IMAGE: "editor:image",
  TABLE: "editor:table",
} as const;

const SETTING_EVENTS = {
  THEME_SYSTEM: "setting:theme-system",
  THEME_LIGHT: "setting:theme-light",
  THEME_DARK: "setting:theme-dark",
  THEME_DARK_WARM: "setting:theme-dark-warm",
  THEME_LIGHT_WARM: "setting:theme-light-warm",
  FONT_FAMILY_SYSTEM: "setting:font-family-system",
  FONT_FAMILY_ARIAL: "setting:font-family-arial",
  FONT_FAMILY_SERIF: "setting:font-family-serif",
  FONT_SIZE_SMALL: "setting:font-size-small",
  FONT_SIZE_MEDIUM: "setting:font-size-medium",
  FONT_SIZE_LARGE: "setting:font-size-large",
  LINE_HEIGHT_SMALL: "setting:line-height-small",
  LINE_HEIGHT_MEDIUM: "setting:line-height-medium",
  LINE_HEIGHT_LARGE: "setting:line-height-large",
  SPELLCHECK: "setting:spellcheck",
  CODE_THEME_FOCUS: "setting:code-theme-focus",
  CODE_THEME_BALANCED: "setting:code-theme-balanced",
  CODE_THEME_COLORLESS: "setting:code-theme-colorless",
  HIGHLIGHT_CONTEXT: "setting:highlight-context",
  HIGHLIGHT_INSIGHT: "setting:highlight-insight",
  HIGHLIGHT_ACTION: "setting:highlight-action",
  NOTE_ITEM_DISPLAY_PREVIEW: "setting:note-item-display-preview",
  NOTE_ITEM_DISPLAY_MINIMAL: "setting:note-item-display-minimal",
  BACKUP_DB: "setting:backup-db",
  RESTORE_DB_BACKUP: "setting:restore-db-backup",
  OPEN_APP_PATH: "setting:open-app-path",
  TOGGLE_SIDEBAR: "setting:toggle-sidebar",
  TOGGLE_FOCUS_MODE: "setting:toggle-focus-mode",
  TOGGLE_PIN_WINDOW: "setting:toggle-pin-window",
  TOGGLE_TOOLBAR: "setting:toggle-toolbar",
  COPY_MCP_CONFIG_ALLOW_ALL: "setting:copy-mcp-config-allow-all",
  COPY_MCP_CONFIG_RESTRICTED: "setting:copy-mcp-config-restricted",
  SET_EDITOR_WIDTH_COMFORTABLE: "setting:set-editor-width-comfortable",
  SET_EDITOR_WIDTH_NORMAL: "setting:set-editor-width-normal",
  SET_EDITOR_WIDTH_WIDE: "setting:set-editor-width-wide",
  EXPORT_MARKDOWN: "setting:export-markdown",
  EXPORT_TEXT: "setting:export-text",
  EXPORT_HTML: "setting:export-html",
  EXPORT_PDF: "setting:export-pdf",
  BACKUP_MARKDOWN: "setting:backup-markdown",
  BACKUP_TEXT: "setting:backup-text",
  BACKUP_HTML: "setting:backup-html",
  BACKUP_PDF: "setting:backup-pdf",
  OPEN_DAILY_NOTE: "setting:open-daily-note",
  CREATE_WELCOME_NOTE: "setting:create-welcome-note",
} as const;

const DEFAULT_SETTINGS: Readonly<AppSettings> = {
  theme: "system",
  font_family: "system",
  font_size: "18",
  line_height: "1.5",
  spellcheck: false,
  code_theme: "balanced",
  highlight: "context",
  note_item_display: "preview",
  window_bounds: { width: 800, height: 500 },
  active_tag: null,
  welcome_note_seeded: false,
};

export {
  ALLOWED_IMPORT_EXTENSIONS,
  ALLOWED_PROTOCOLS,
  APP_EVENTS,
  DEFAULT_SETTINGS,
  EDITOR_EVENTS,
  EDITOR_WIDTH,
  EMPTY_DOC,
  IMAGE_SWEEP_TIMEOUT_MS,
  LOCALHOST_HOSTS,
  MAX_BYTES_FILE,
  MAX_CHARACTERS,
  MAX_SEARCH_LENGTH,
  MENU_TYPES,
  MIN_SEARCH_LENGTH,
  ONE_MINUTE,
  SETTING_EVENTS,
  TABLE_ACTIONS,
  UNTITLED,
};
