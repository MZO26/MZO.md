import { handleCreateWelcomeNote } from "@/notes/note-actions";
import { handleUpdateSettings } from "@/settings/setting-actions";
import { noteStore } from "@/state/state";
import { IS_MAC, KEY_LABELS } from "@/utils/shortcuts";
import type { ShortcutToken } from "@/utils/types";
import type { AppSettings } from "@shared/schemas/store-schema";

export type WelcomeNote = {
  title: string;
  content: string;
};

const WELCOME_NOTE_TITLE = "Welcome";

type KeyPart = ShortcutToken | (string & {});

type NonEmptyKeyParts = [first: KeyPart, ...rest: KeyPart[]];

const KEY_MAP = new Map<string, string>(Object.entries(KEY_LABELS));

async function maybeSeedWelcomeNote(settings: Readonly<AppSettings>) {
  if (settings.welcome_note_seeded) return;
  const isFreshInstall = noteStore.get("notes").length === 0;
  if (!isFreshInstall) {
    await handleUpdateSettings({ welcome_note_seeded: true });
    return;
  }
  const id = await handleCreateWelcomeNote(createWelcomeNote());
  if (!id) return;
  await handleUpdateSettings({ welcome_note_seeded: true });
  return id;
}

function formatCombo(...parts: KeyPart[]) {
  return parts.map((part) => KEY_MAP.get(part) ?? part).join(IS_MAC ? "" : " + ");
}

function k(...parts: NonEmptyKeyParts) {
  return `\`${formatCombo(...parts)}\``;
}

function createWelcomeNote(): WelcomeNote {
  const content = `# Welcome

This note is your playground. Edit it, test features, or delete it whenever you're ready — everything here stays searchable.

> [!TIP]
> **One bar for everything:** Press ${k("mod", "P")} to open the Quick Switcher and search titles or content. Use a prefix to switch modes:
> - \`#\` filter or create tags
> - \`[[\` link to another note
> - \`/\` or \`>\` run commands and open settings

## Getting Started

- [x] Open the welcome note
- [ ] Click this checkbox to mark it done
- [ ] Press ${k("mod", "P")} and type \`/\` to run a command
- [ ] Click [[My First Note]] to create and link your first page
- [ ] Create a blank note with ${k("mod", "N")}

## Organization & Links

- **Tags:** Group notes with #welcome, #ideas, or #projects and filter them via \`#\` in the Quick Switcher.
- **Wikilinks:** Connect thoughts with \`[[Note Title]]\` — if a note doesn't exist yet, selecting it creates one automatically.

## Formatting & Markdown

Write directly in Markdown, use shortcuts, or toggle the toolbar (${k("mod", ".")}):

- **Bold** (\`**text**\`), *Italic* (\`*text*\`), ++Underline++ (\`++text++\`), ==Highlight== (\`==text==\`), and ~~Strikethrough~~ (\`~~text~~\`)
- Subscript H~2~O (\`~text~\`), superscript E = mc^2^ (\`^text^\`), and inline code \`const ready = true;\` (\`\` \`code\` \`\`)
- Headings (\`#\`–\`######\`), lists (\`- \`, \`1. \`, \`[] \`), and dividers (\`---\`)

\`\`\`ts
// Code blocks: triple backticks or ${formatCombo("mod", "shift", "C")}
const greeting = "Hello, notes!";
\`\`\`

\`\`\`mermaid
flowchart LR
  Idea[Capture Idea] --> Note[Write Note] --> Link[[Connect with Wikilinks]]
\`\`\`

> [!NOTE]
> Callouts support \`NOTE\`, \`TIP\`, \`INFO\`, \`WARNING\`, and \`DANGER\` (e.g. \`> [!WARNING]\`).

---

## Keyboard Shortcuts

### App & Navigation

| Shortcut | Action |
|---|---|
| ${k("mod", "N")} | New note |
| ${k("mod", "P")} | Quick Switcher |
| ${k("mod", "G")} / ${k("mod", "F")} | Global search / Document search |
| ${k("mod", "O")} / ${k("mod", ".")} | Toggle sidebar / toolbar |
| ${k("mod", "W")} / ${k("F11")} | Editor width / Focus mode |
| ${k("mod", ",")} | Open settings |
| ${k("mod", "+")} / ${k("mod", "-")} / ${k("mod", "0")} | Zoom in / out / reset |

### Formatting & Structure

| Shortcut | Markdown | Action |
|---|---|---|
| ${k("mod", "B")} / ${k("mod", "I")} | \`**\` / \`*\` | Bold / Italic |
| ${k("mod", "U")} / ${k("mod", "S")} | \`++\` / \`~~\` | Underline / Strikethrough |
| ${k("mod", "H")} / ${k("mod", "E")} | \`==\` / \`\`\` \` \`\`\` | Highlight / Inline code |
| ${k("mod", "shift", ",")} / ${k("mod", "shift", ".")} | \`~\` / \`^\` | Subscript / Superscript |
| ${k("mod", "shift", "1")}-${k("6")} | \`#\`-\`######\` | Headings 1-6 |
| ${k("mod", "shift", "L")} / ${k("mod", "shift", "O")} / ${k("mod", "shift", "T")} | \`-\` / \`1.\` / \`[]\` | Bullet / Ordered / Task list |
| ${k("mod", "shift", "B")} / ${k("mod", "shift", "C")} / ${k("mod", "shift", "R")} | \`>\` / \`\`\`\` \`\`\` \`\`\`\` / \`---\` | Quote / Code block / Divider |

### Editing, Links & Tables

| Shortcut | Action |
|---|---|
| ${k("mod", "Z")} / ${k("mod", "Y")} (${k("mod", "shift", "Z")}) | Undo / Redo |
| ${k("mod", "A")} / ${k("mod", "shift", "V")} | Select all / Paste plain text |
| ${k("Tab")} / ${k("shift", "Tab")} | Indent / Outdent list (or next / prev table cell) |
| ${k("shift", "enter")} / ${k("mod", "shift", "enter")} | Hard break / Space after block |
| ${k("Escape")} | Unfocus editor |
| ${k("mod", "K")} / ${k("mod", "alt", "enter")} | Toggle link / Open link |
| ${k("mod", "alt", "I")} / ${k("mod", "alt", "T")} | Insert image / Insert table |
| ${k("mod", "alt", "↑")} ${k("↓")} ${k("←")} ${k("→")} | Add table row or column |
| ${k("mod", "alt", "Backspace")} | Delete table |
`;

  return { title: WELCOME_NOTE_TITLE, content };
}

export { createWelcomeNote, maybeSeedWelcomeNote };
