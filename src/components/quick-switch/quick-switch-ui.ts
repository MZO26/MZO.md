import type { QuickSwitchState } from "@/components/quick-switch/quick-switch-init";
import { scrollItemIntoView } from "@/components/quick-switch/quick-switch-navigation";
import { EXPORT_KEYS } from "@/settings/setting-actions";
import { CHECKMARK, NOTE_SECTION } from "@/utils/constants";
import { useDialog } from "@/utils/registry";
import { IS_MAC, KEY_LABELS } from "@/utils/shortcuts";
import type { QuickSwitchDisplayBadge, Sections, ShortcutToken, TaskSummary } from "@/utils/types";
import { createInfoSpan, createTooltipContent } from "@/utils/ui";
import type { Id } from "@shared/schemas/note-schema";
import { stateStore } from "@shared/state";

const QS_SECTION_LABEL_FORMATTER: Record<Sections, (n: number) => string> = {
  recent: (n) => `Recent (${n})`,
  backlink: (n) => `Backlinks (${n})`,
  outgoing: (n) => `Links (${n})`,
  related: (n) => `Related (${n})`,
  search: (n) => `Matching (${n})`,
  command: (n) => `Commands (${n})`,
  images: (n) => `Images (${n})`,
  setting: (n) => `Settings (${n})`,
  tag: (n) => `Tags (${n})`,
  create: () => `Create new note`,
  wikilink: () => `Link note`,
  fulltext: (n) => `Full-text matches (${n})`,
};

function getSectionLabel(section: Sections, count: Record<Sections, number>) {
  return QS_SECTION_LABEL_FORMATTER[section](count[section]);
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

function createTaskBadge(tasks: Readonly<TaskSummary>) {
  const { completed, total, openTitles } = tasks;
  const allDone = completed === total;
  const label = allDone ? `${completed}/${total}\u2002${CHECKMARK}` : `${completed}/${total}`;
  const className = allDone
    ? "quick-switch-command-badge quick-switch-task-badge--done"
    : "quick-switch-command-badge";
  const badge = createInfoSpan(label, className);
  const header = `${completed} of ${total} tasks completed`;
  if (openTitles.length > 0) {
    const preview = openTitles.slice(0, 5).map((t) => `• ${t}`);
    if (openTitles.length > 5) {
      preview.push(`… and ${openTitles.length - 5} more`);
    }
    badge.title = `${header}\n\nOpen:\n${preview.join("\n")}`;
  } else {
    badge.title = header;
  }
  return badge;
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
    const label = isActive ? `${item.count}\u2002${CHECKMARK}` : String(item.count);
    element.appendChild(createInfoSpan(label, "quick-switch-command-badge"));
  } else if ("tasks" in item && item.tasks) {
    const badge = createTaskBadge(item.tasks);
    element.appendChild(badge);
  } else if (isActive) {
    element.appendChild(createInfoSpan(` ${CHECKMARK} `, "quick-switch-command-badge"));
  }
  element.toggleAttribute(
    "disabled",
    (item.section === "command" ||
      ("commandKey" in item && EXPORT_KEYS.includes(item.commandKey))) &&
      !activeId,
  );
  return element;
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

export { renderTitleList, setShortcuts, updateSelection };
