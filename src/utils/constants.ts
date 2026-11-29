const NAV_KEYS = new Set(["ArrowDown", "ArrowUp", "Enter", "Backspace"]);

const DEBOUNCE_MS = {
  very_fast: 150,
  fast: 200,
  normal: 300,
  slow: 2000,
} as const;

const MIME_TO_EXT: Record<string, string | undefined> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
};

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

const MAX_SIZE = 25 * 1024 * 1024; // 25MB -> 25MB * 1024 = 25,600KB -> *1024 = 26,214,400B. file.size from JS is always in bytes

const YIELD_MS = 300;

const MAX_FILE_DROPS = 1000;

const MAX_DROP_PASTE_CHARACTERS = 1_000_000;

const MAX_DROP_LENGTH = 100;

const NODE_BASELINE = 5000;

const UNTAGGED = "_untagged_";

const SIDEBAR_ALL_NOTES_LIMIT = 50;

const MAX_WORKER_TIMEOUT_MS = 180_000;

const IMAGE_MAX_WIDTH = 1600;

const IMAGE_QUALITY = 0.85;

const THEME_MAP = {
  system: "system",
  light: "light",
  dark: "dark",
  light_warm: "light",
  dark_warm: "dark",
} as const;

const CODE_THEME_MAP = {
  focus: { dark: "github-dark", light: "github-light" },
  balanced: { dark: "atom-one-dark", light: "atom-one-light" },
  colorless: { dark: "colorless", light: "colorless" },
} as const;

const MOVEABLE_BLOCKS = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "codeBlock",
  "bulletList",
  "orderedList",
  "listItem",
  "callout",
]);

const MOVEABLE_CONTAINERS = new Set([
  "doc",
  "bulletList",
  "orderedList",
  "taskList",
  "blockquote",
  "callout",
]);

const DOMPURIFY_CONFIG = {
  FORBID_TAGS: [
    "script",
    "style",
    "iframe",
    "object",
    "embed",
    "form",
    "button",
    "select",
    "textarea",
    "base",
    "link",
    "meta",
    "noscript",
    "template",
  ],
  FORBID_ATTR: [
    "onerror",
    "onload",
    "onclick",
    "onmouseover",
    "onmouseout",
    "onmouseenter",
    "onmouseleave",
    "onfocus",
    "onblur",
    "onchange",
    "oninput",
    "onsubmit",
    "onreset",
    "onkeydown",
    "onkeyup",
    "onkeypress",
    "oncontextmenu",
    "ondblclick",
    "ondrag",
    "ondrop",
    "style",
    "formaction",
    "srcdoc",
    "xlink:href",
  ],
  ALLOW_ONLY_SAFE_URI_ATTRIBUTES: true,
  FORCE_BODY: true,
  ALLOWED_URI_REGEXP: /^(?:(?:https|appimg):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
};

const MERMAID_DOMPURIFY_CONFIG = {
  USE_PROFILES: { svg: true, svgFilters: true, html: true },
  ADD_TAGS: ["foreignobject"],
  ADD_ATTR: ["dominant-baseline"],
  HTML_INTEGRATION_POINTS: { foreignobject: true },
  FORBID_TAGS: ["form"],
};

const BASE_MERMAID_CONFIG = {
  startOnLoad: false,
  securityLevel: "strict",
  theme: "base",
} as const;

const LIGHT_PRINT_VARIABLES = {
  darkMode: false,
  background: "#ffffff",
  primaryColor: "#f0f0f0",
  secondaryColor: "#f5f5f5",
  tertiaryColor: "rgba(0, 0, 0, 0.03)",
  mainBkg: "#f0f0f0",
  clusterBkg: "rgba(0, 0, 0, 0.02)",
  edgeLabelBackground: "#ffffff",
  primaryTextColor: "#1a1a1a",
  secondaryTextColor: "#1a1a1a",
  tertiaryTextColor: "#333333",
  textColor: "#1a1a1a",
  noteTextColor: "#333333",
  primaryBorderColor: "#bbbbbb",
  secondaryBorderColor: "#bbbbbb",
  tertiaryBorderColor: "#dddddd",
  nodeBorder: "#bbbbbb",
  clusterBorder: "#dddddd",
  noteBorderColor: "#cccccc",
  lineColor: "#555555",
  noteBkgColor: "#f5f5f5",
  fontFamily: "inherit",
} as const;

const KATEX_MACROS = {
  "\\R": "\\mathbb{R}",
  "\\N": "\\mathbb{N}",
  "\\Z": "\\mathbb{Z}",
  "\\Q": "\\mathbb{Q}",
  "\\C": "\\mathbb{C}",
  "\\P": "\\mathbb{P}",
  "\\E": "\\mathbb{E}",
  "\\Var": "\\operatorname{Var}",
  "\\Cov": "\\operatorname{Cov}",
  "\\Prob": "\\operatorname{P}",
  "\\dd": "\\,\\mathrm{d}",
  "\\dx": "\\,\\mathrm{d}x",
  "\\dy": "\\,\\mathrm{d}y",
  "\\dz": "\\,\\mathrm{d}z",
  "\\abs": "\\left|#1\\right|",
  "\\norm": "\\left\\lVert#1\\right\\rVert",
  "\\set": "\\left\\{#1\\right\\}",
};

const SHARED_KATEX_OPTIONS = {
  strict: "ignore" as const,
  maxExpand: 500,
  maxSize: 12,
  throwOnError: false,
  macros: { ...KATEX_MACROS },
};

const EXPORT_LABELS = {
  md: "EXPORT_MARKDOWN",
  txt: "EXPORT_TEXT",
  html: "EXPORT_HTML",
  pdf: "EXPORT_PDF",
} as const;

const BACKUP_LABELS = {
  md: "BACKUP_MARKDOWN",
  txt: "BACKUP_TEXT",
  html: "BACKUP_HTML",
  pdf: "BACKUP_PDF",
} as const;

const CALLOUT_LABELS = {
  note: "CALLOUT_NOTE",
  tip: "CALLOUT_TIP",
  warning: "CALLOUT_WARNING",
  danger: "CALLOUT_DANGER",
  info: "CALLOUT_INFO",
} as const;

const EDITOR_WIDTH_LABELS = {
  comfortable: "SET_EDITOR_WIDTH_COMFORTABLE",
  normal: "SET_EDITOR_WIDTH_NORMAL",
  wide: "SET_EDITOR_WIDTH_WIDE",
} as const;

const EDITOR_WIDTH = ["comfortable", "normal", "wide"] as const;

const NOTE_SECTION = ["search", "recent", "backlink", "outgoing", "related"] as const;

export {
  ALLOWED_TYPES,
  BACKUP_LABELS,
  BASE_MERMAID_CONFIG,
  CALLOUT_LABELS,
  CODE_THEME_MAP,
  DEBOUNCE_MS,
  DOMPURIFY_CONFIG,
  EDITOR_WIDTH,
  EDITOR_WIDTH_LABELS,
  EXPORT_LABELS,
  IMAGE_MAX_WIDTH,
  IMAGE_QUALITY,
  LIGHT_PRINT_VARIABLES,
  MAX_DROP_LENGTH,
  MAX_DROP_PASTE_CHARACTERS,
  MAX_FILE_DROPS,
  MAX_SIZE,
  MAX_WORKER_TIMEOUT_MS,
  MERMAID_DOMPURIFY_CONFIG,
  MIME_TO_EXT,
  MOVEABLE_BLOCKS,
  MOVEABLE_CONTAINERS,
  NAV_KEYS,
  NODE_BASELINE,
  NOTE_SECTION,
  SHARED_KATEX_OPTIONS,
  SIDEBAR_ALL_NOTES_LIMIT,
  THEME_MAP,
  UNTAGGED,
  YIELD_MS,
};
