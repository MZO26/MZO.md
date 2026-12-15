import { APP_EVENTS, EDITOR_EVENTS } from "@shared/shared-constants";

const TOOLBAR_ACTIONS = {
  TOGGLE_SIDEBAR: { action: APP_EVENTS.TOGGLE_SIDEBAR, icon: "SquarePaddingLeft" },
  UNDO: { action: EDITOR_EVENTS.UNDO, icon: "Undo2" },
  REDO: { action: EDITOR_EVENTS.REDO, icon: "Redo2" },
  SEARCH: { action: APP_EVENTS.TOGGLE_EDITOR_SEARCH, icon: "Search" },
  QUICK_SWITCH: { action: APP_EVENTS.TOGGLE_QUICK_SWITCH, icon: "FileClock" },
  DIVIDER1: { type: "divider" },
  BOLD: { action: EDITOR_EVENTS.BOLD, icon: "Bold" },
  ITALIC: { action: EDITOR_EVENTS.ITALIC, icon: "Italic" },
  STRIKE: { action: EDITOR_EVENTS.STRIKE, icon: "Strikethrough" },
  UNDERLINE: { action: EDITOR_EVENTS.UNDERLINE, icon: "Underline" },
  HIGHLIGHT: { action: EDITOR_EVENTS.HIGHLIGHT, icon: "Highlighter" },
  DIVIDER2: { type: "divider" },
  HEADING1: { action: EDITOR_EVENTS.HEADING_1, icon: "Heading1" },
  HEADING2: { action: EDITOR_EVENTS.HEADING_2, icon: "Heading2" },
  HEADING3: { action: EDITOR_EVENTS.HEADING_1, icon: "Heading3" },
  DIVIDER3: { type: "divider" },
  BULLET_LIST: { action: EDITOR_EVENTS.BULLET_LIST, icon: "List" },
  ORDERED_LIST: { action: EDITOR_EVENTS.ORDERED_LIST, icon: "ListOrdered" },
  TASK_LIST: { action: EDITOR_EVENTS.TASK_LIST, icon: "ListChecks" },
  BLOCK_QUOTE: { action: EDITOR_EVENTS.BLOCK_QUOTE, icon: "TextQuote" },
  DIVIDER4: { type: "divider" },

  INLINE_CODE: { action: EDITOR_EVENTS.INLINE_CODE, icon: "Code" },
  CODE_BLOCK: { action: EDITOR_EVENTS.CODE_BLOCK, icon: "CodeXml" },
  HORIZONTAL_RULE: { action: EDITOR_EVENTS.HORIZONTAL_RULE, icon: "SeparatorHorizontal" },
  DIVIDER5: { type: "divider" },
  LINK: { action: EDITOR_EVENTS.LINK, icon: "Link" },
  IMAGE: { action: EDITOR_EVENTS.IMAGE, icon: "Image" },
  TABLE: { action: EDITOR_EVENTS.TABLE, icon: "Grid2x2" },
} as const;

export { TOOLBAR_ACTIONS };
