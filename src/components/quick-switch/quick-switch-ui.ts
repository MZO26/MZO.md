import { editorCommands } from "@/components/editor/editor-commands";
import { truncateTitle } from "@/components/editor/editor-generators";
import type { QuickSwitchState } from "@/components/quick-switch/quick-switch-init";
import { scrollItemIntoView } from "@/components/quick-switch/quick-switch-navigation";
import { applyView, restoreSidebarScope } from "@/components/sidebar/sidebar-views";
import { handleCreateNote, handleSelectNote } from "@/notes/note-actions";
import { EXPORT_KEYS } from "@/settings/setting-actions";
import { settingsCommands } from "@/settings/settings-commands";
import { settingsStore, stateStore } from "@/state/state";
import { NOTE_SECTION, UNTAGGED } from "@/utils/constants";
import { useCore, useDialog } from "@/utils/registry";
import { IS_MAC, KEY_LABELS } from "@/utils/shortcuts";
import type { QuickSwitchDisplayBadge, Sections, ShortcutToken } from "@/utils/types";
import { createGlobalSpinner, createInfoSpan, createTooltipContent } from "@/utils/ui";
import type { Id } from "@shared/schemas/note-schema";

const IMG_PREFIX = "appimg:///";

function getSectionLabel(section: Sections, count: Record<Sections, number>) {
  switch (section) {
    case "recent":
      return `Recent (${count.recent})`;
    case "backlink":
      return `Backlinks (${count.backlink})`;
    case "outgoing":
      return `Links (${count.outgoing})`;
    case "related":
      return `Related (${count.related})`;
    case "search":
      return `Matching (${count.search})`;
    case "command":
      return `Commands (${count.command})`;
    case "images":
      return `Images (${count.images})`;
    case "setting":
      return `Settings (${count.setting})`;
    case "tag":
      return `Tags (${count.tag})`;
    case "create":
      return `Create new note`;
    case "wikilink":
      return `Link note`;
    case "fulltext":
      return `Full-text matches (${count.fulltext})`;
    default:
      section satisfies never;
      return "";
  }
}

function getSectionCount(qsState: Readonly<QuickSwitchState>) {
  const count = {} as Record<Sections, number>;
  for (const note of qsState.currentDisplayNotes) {
    count[note.section] = (count[note.section] ?? 0) + 1;
  }
  return count;
}

function renderTitleList(qsState: Readonly<QuickSwitchState>) {
  const { switchListEl } = useDialog("switchListEl");
  switchListEl.replaceChildren();
  if (qsState.currentDisplayNotes.length === 0) {
    switchListEl.appendChild(createInfoSpan("Nothing to display.", "quick-switch-empty"));
    return;
  }
  const activeId = stateStore.get("activeId") as Id | null;
  let lastSection: Sections | null = null;
  for (const [index, item] of qsState.currentDisplayNotes.entries()) {
    if (item.section !== lastSection) {
      switchListEl.appendChild(createSectionHeader(item.section, qsState));
      lastSection = item.section;
    }
    switchListEl.appendChild(createOptionEl(item, index, qsState.activeIndex, activeId));
  }
}

function createSectionHeader(section: Sections, qsState: Readonly<QuickSwitchState>) {
  const header = document.createElement("div");
  header.className = "quick-switch-section-header";
  header.textContent = getSectionLabel(section, getSectionCount(qsState));
  return header;
}

function createOptionEl(
  item: Readonly<QuickSwitchDisplayBadge>,
  index: number,
  activeIndex: number,
  activeId: Id | null,
) {
  const element = document.createElement("div");
  element.className = "quick-switch-item";
  if (index === activeIndex) element.classList.add("active");
  element.dataset["index"] = String(index);
  const title = NOTE_SECTION.some((s) => s === item.section)
    ? item.title
    : createTooltipContent(item.title);
  element.title = title;
  element.appendChild(createInfoSpan(title));
  const isActive = "isActive" in item && item.isActive;
  if (isActive) element.classList.add("is-command-active");
  if (item.section === "fulltext") {
    element.classList.add("has-snippet");
    const snippetEl = document.createElement("span");
    snippetEl.className = "quick-switch-item-snippet";
    // already sanitized via dompurify
    snippetEl.innerHTML = item.snippet;
    element.appendChild(snippetEl);
  }
  if (item.section === "images") {
    const thumb = document.createElement("img");
    Object.assign(thumb, {
      src: `appimg:///${item.hash}`,
      alt: "",
      loading: "lazy",
      decoding: "async",
    });
    element.appendChild(thumb);
  }
  if (item.section === "tag") {
    const label = isActive ? ` ${item.count} ✓ ` : String(item.count);
    element.appendChild(createInfoSpan(label, "quick-switch-command-badge"));
  } else if (isActive) {
    element.appendChild(createInfoSpan(" ✓ ", "quick-switch-command-badge"));
  }
  element.toggleAttribute(
    "disabled",
    (item.section === "command" ||
      ("commandKey" in item && EXPORT_KEYS.includes(item.commandKey))) &&
      !activeId,
  );
  return element;
}

async function selectActive(
  qsState: Readonly<QuickSwitchState>,
  event?: KeyboardEvent | MouseEvent,
) {
  const { switchDialog } = useDialog("switchDialog");
  const selected = qsState.currentDisplayNotes[qsState.activeIndex];
  if (!selected) return;
  switchDialog.close();
  const section = selected.section;
  switch (section) {
    case "command": {
      const { editor } = useCore("editor");
      if (!stateStore.get("activeId")) return;
      void editorCommands[selected.commandKey]?.run(editor);
      return;
    }
    case "setting": {
      void settingsCommands[selected.commandKey]?.run();
      return;
    }
    case "images": {
      const { editor } = useCore("editor");
      const targetHash = selected.title;
      let foundPos: number | null = null;
      editor.state.doc.descendants((node, pos) => {
        if (foundPos !== null) return false;
        if (node.type.name !== "image") return true;
        const src = node.attrs["src"];
        if (typeof src !== "string") return false;
        const hash = src.startsWith(IMG_PREFIX) ? src.slice(IMG_PREFIX.length) : undefined;
        if (hash === targetHash) {
          foundPos = pos;
        }
        return false;
      });
      if (foundPos !== null) {
        editor.chain().focus().setNodeSelection(foundPos).scrollIntoView().run();
      }
      return;
    }
    case "tag": {
      const activeTag = settingsStore.get("active_tag");
      const clickedTag = selected.title === "Untagged" ? UNTAGGED : selected.title;
      const isNew = selected.count === 0 && clickedTag !== UNTAGGED;
      if ((isNew || event?.shiftKey) && clickedTag !== UNTAGGED) {
        const { editor } = useCore("editor");
        if (!editor.isEditable || editor.isActive("codeBlock")) return;
        const normalized = selected.title.replace(/[#\s]+/g, "").toLowerCase();
        if (!normalized) return;
        const pos = editor.state.selection.to;
        editor.chain().focus().insertNoteTag({ from: pos, to: pos, id: normalized }).run();
        return;
      }
      await applyView(activeTag === clickedTag ? null : clickedTag);
      return;
    }
    case "wikilink": {
      const { editor } = useCore("editor");
      if (!editor.isEditable || editor.isActive("codeBlock")) return;
      const normalizedTitle = selected.title.replace(/[\[\]]/g, "").trim();
      if (!normalizedTitle) return;
      const pos = editor.state.selection.to;
      editor
        .chain()
        .focus()
        .insertWikiLink({
          from: pos,
          to: pos,
          id: selected.id,
          title: normalizedTitle,
        })
        .run();
      return;
    }
    case "create": {
      const rawTitle = selected.title.trim();
      if (!rawTitle) return;
      const { editor } = useCore("editor");
      await handleCreateNote({
        activeTitle: truncateTitle(rawTitle),
        shouldNavigate: true,
      });
      editor.commands.focus();
      restoreSidebarScope();
      return;
    }
    case "search":
    case "recent":
    case "backlink":
    case "outgoing":
    case "related": {
      if (event?.shiftKey) {
        const { switchListSearchInput } = useDialog("switchListSearchInput");
        const { editor } = useCore("editor");
        const rawTitle = switchListSearchInput.value.trim();
        if (!rawTitle) return;
        await handleCreateNote({
          activeTitle: truncateTitle(rawTitle),
          shouldNavigate: true,
        });
        editor.commands.focus();
        restoreSidebarScope();
        return;
      }
      if (stateStore.get("activeId") === selected.id) return;
      const loading = createGlobalSpinner();
      await loading.wrap(() => handleSelectNote(selected.id));
      restoreSidebarScope();
      return;
    }
    case "fulltext": {
      const { switchListSearchInput } = useDialog("switchListSearchInput");
      const normalized = switchListSearchInput.value.trim() ?? "";
      const loading = createGlobalSpinner();
      await loading.wrap(() =>
        handleSelectNote(selected.id, {
          snippet: selected.snippet,
          query: normalized,
        }),
      );
      restoreSidebarScope();
      return;
    }
    default:
      section satisfies never;
      return "";
  }
}

function updateSelection(qsState: Readonly<QuickSwitchState>) {
  const { switchListEl } = useDialog("switchListEl");
  const items = switchListEl.querySelectorAll<HTMLDivElement>(".quick-switch-item");
  for (const [index, item] of items.entries()) {
    const isActive = index === qsState.activeIndex;
    item.classList.toggle("active", isActive);
    if (isActive) {
      scrollItemIntoView(switchListEl, item);
    }
  }
}

function isShortcutToken(token: string): token is ShortcutToken {
  return Object.hasOwn(KEY_LABELS, token);
}

function formatShortcut(combo: string) {
  return combo
    .toLowerCase()
    .split("+")
    .map((part) => {
      const k = part.trim();
      return isShortcutToken(k) ? KEY_LABELS[k] : k.toUpperCase();
    })
    .join(IS_MAC ? "" : "+");
}

function setShortcuts(root: ParentNode = document) {
  for (const element of root.querySelectorAll<HTMLElement>("kbd[data-shortcut]")) {
    const shortcut = element.dataset["shortcut"];
    if (shortcut) {
      element.textContent = formatShortcut(shortcut);
      element.removeAttribute("data-shortcut");
    }
  }
}

export { renderTitleList, selectActive, setShortcuts, updateSelection };
