import { getNotesWithImages, getRelatedNotes } from "@/api/api";
import type { EditorEventStrings } from "@/api/event-emitter";
import { editorCommands } from "@/components/editor/editor-commands";
import type { QuickSwitchState } from "@/components/quick-switch/quick-switch-init";
import { filterByTitle, getMatchedImageItems } from "@/components/quick-switch/quick-switch-search";
import {
  triggerCreateNote,
  triggerFocusImageByHash,
  triggerFtsBadgeSelect,
  triggerInsertNoteTag,
  triggerInsertWikilink,
  triggerNoteBadgeSelect,
} from "@/components/quick-switch/quick-switch-triggers";
import { renderTitleList } from "@/components/quick-switch/quick-switch-ui";
import { settingsCommands, type SettingEventStrings } from "@/settings/settings-commands";
import { SYSTEM_TAGS } from "@/utils/constants";
import { memoize, rendererLogger } from "@/utils/helpers";
import { useCore, useDialog } from "@/utils/registry";
import type { NoteSection, QuickSwitchDisplayBadge, Sections } from "@/utils/types";
import { isNoteID, type Id, type Link, type NoteListItem } from "@shared/schemas/note-schema";
import { noteStore, settingsStore, stateStore } from "@shared/state";

function tokenize(text: string) {
  if (!text) return [];
  const matches = text.toLowerCase().match(/\p{L}+/gu);
  return matches ?? [];
}

function checkNoteSimilarity(titleA: string, titleB: string) {
  const setA = new Set(tokenize(titleA));
  const setB = new Set(tokenize(titleB));
  if (setA.size === 0 && setB.size === 0) return 1.0;
  if (setA.size === 0 || setB.size === 0) return 0.0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const minSize = Math.min(setA.size, setB.size);
  const containmentRatio = intersection / minSize;
  if (containmentRatio === 1.0) {
    return 0.85;
  }
  return (2 * intersection) / (setA.size + setB.size);
}

const getSimilarityMatching = memoize(
  async (activeId: Id, notes: readonly NoteListItem[], noteIndex: Map<Id, NoteListItem>) => {
    const comparison = noteIndex.get(activeId);
    if (!comparison) return [];
    const relatedNotesQuery = await getRelatedNotes(activeId);
    const relatedNotes = relatedNotesQuery.success ? relatedNotesQuery.data : [];
    const titleIndex = new Map(notes.map((n) => [n.title, n.id]));
    for (const index of titleIndex.entries()) {
      if (activeId === index[1]) continue;
      const similarity = checkNoteSimilarity(comparison.title, index[0]);
      if (similarity >= 0.75) {
        rendererLogger.devLog(`Similar note found: ${index[0]}`);
        if (isNoteID(index[1])) {
          const note = noteIndex.get(index[1]);
          if (!note) continue;
          relatedNotes.push({
            id: index[1],
            title: note.title,
          });
        }
      }
    }
    rendererLogger.devLog(
      "[getSimilarityMatching]: matched notes:",
      relatedNotes.map((n) => ({ id: n.id, title: n.title })),
    );
    return relatedNotes;
  },
);

function getAllUsableEditorCommands() {
  const { editor } = useCore("editor");
  const commands: QuickSwitchDisplayBadge[] = [];
  for (const key of Object.keys(editorCommands) as EditorEventStrings[]) {
    const value = editorCommands[key];
    if (value.isDisabled?.(editor)) continue;
    commands.push({
      title: key.replace("editor:", "").replaceAll("-", " "),
      section: "command" as const,
      commandKey: key,
      isActive: value.isActive?.(editor) ?? false,
    });
  }
  return commands;
}

function getSettingsCommands() {
  const commands: QuickSwitchDisplayBadge[] = [];
  for (const key of Object.keys(settingsCommands) as SettingEventStrings[]) {
    const value = settingsCommands[key];
    commands.push({
      title: key.replace("setting:", "").replaceAll("-", " "),
      section: "setting" as const,
      commandKey: key,
      isActive: value.isActive?.() ?? false,
    });
  }
  return commands;
}

async function getTags(notes: readonly NoteListItem[]): Promise<QuickSwitchDisplayBadge[]> {
  const tagCount = new Map<string, number>();
  let untaggedCount = 0;
  for (const note of notes) {
    if (!note.tags.length) {
      untaggedCount++;
      continue;
    }
    for (const tag of note.tags) {
      tagCount.set(tag, (tagCount.get(tag) ?? 0) + 1);
    }
  }
  const activeTag = settingsStore.get("active_tag");
  const entries = [...tagCount.entries()].sort(([, a], [, b]) => b - a);
  const imgTagCount = await getNotesWithImages()
    .then((v) => (v.success && Array.isArray(v.data) ? v.data.length : 0))
    .catch((error: unknown) => {
      rendererLogger.appError(error);
      return 0;
    });
  entries.push([SYSTEM_TAGS.UNTAGGED, untaggedCount], [SYSTEM_TAGS.WITH_IMAGES, imgTagCount]);
  return entries.map(([title, count]) => ({
    title,
    section: "tag" as const,
    count,
    isActive: activeTag === title,
  })) satisfies QuickSwitchDisplayBadge[];
}

function toDisplayBadges(
  ids: Iterable<Id>,
  section: Extract<Sections, NoteSection>,
  noteIndex: Map<Id, NoteListItem>,
  { limit = Infinity }: { limit?: number } = {},
): QuickSwitchDisplayBadge[] {
  const badges: QuickSwitchDisplayBadge[] = [];
  for (const id of new Set(ids)) {
    if (badges.length >= limit) break;
    const note = noteIndex.get(id);
    if (note) {
      const total = note.tasks.length;
      const openTitles = note.tasks.flatMap((t) =>
        !t.task_checked ? [t.task_text.trim() || "(Untitled task)"] : [],
      );
      const completed = total - openTitles.length;
      console.log(note.title, note.tasks);
      badges.push({
        id: note.id,
        title: note.title,
        section,
        ...(total > 0 ? { tasks: { completed, total, openTitles } } : {}),
      });
    }
  }
  return badges;
}

async function computeDisplayNotes() {
  const activeId = stateStore.get("activeId") as Id | null;
  const { recentNotes, notes, noteIndex } = noteStore.getState();
  const recentBadges = toDisplayBadges(recentNotes, "recent", noteIndex);
  const activeNote = activeId ? noteIndex.get(activeId) : undefined;
  if (!activeNote) return recentBadges;
  const { backlinks, outgoingLinks } = computeActiveNoteLinks(activeNote, notes);
  const relatedNotes = await getSimilarityMatching(activeNote.id, notes, noteIndex);
  const sections = [
    [backlinks, "backlink"],
    [outgoingLinks, "outgoing"],
    [relatedNotes, "related"],
  ] as const;
  return recentBadges.concat(
    sections.flatMap(([items, section]) =>
      toDisplayBadges(
        items.map((item) => item.id),
        section,
        noteIndex,
      ),
    ),
  );
}

async function getAllCommands(
  id: Id | null,
  nextQuery: string = ">",
  qsState: Readonly<QuickSwitchState>,
) {
  const cmdQuery = nextQuery.slice(1).trim();
  const matchedCommands = filterByTitle(cmdQuery, getAllUsableEditorCommands());
  const matchedSettings = filterByTitle(cmdQuery, getSettingsCommands());
  const matchedImages = await getMatchedImageItems(id, cmdQuery, qsState);
  return [...matchedCommands, ...matchedSettings, ...matchedImages];
}

async function getAllTags(nextQuery: string) {
  const tagQuery = nextQuery.slice(1).trim().toLowerCase();
  const notes = noteStore.get("notes");
  const matchedTags = filterByTitle(tagQuery, await getTags(notes));
  const exactMatch = matchedTags.some((t) => t.title.toLowerCase() === tagQuery);
  if (tagQuery.length > 0 && !exactMatch) {
    matchedTags.push({
      title: tagQuery,
      section: "tag",
      count: 0,
      isActive: false,
    });
  }
  return matchedTags;
}

function sameLinkInputs(
  [a1, n1]: [NoteListItem, readonly NoteListItem[]],
  [a2, n2]: [NoteListItem, readonly NoteListItem[]],
) {
  if (a1.id !== a2.id || a1.links !== a2.links) return false;
  if (n1 === n2) return true;
  if (n1.length !== n2.length) return false;
  for (let i = 0; i < n1.length; i++) {
    const r1 = n1[i];
    const r2 = n2[i];
    if (!r1 || !r2) return false;
    if (r1.id !== r2.id || r1.links !== r2.links) return false;
  }
  return true;
}

const computeActiveNoteLinks = memoize(
  (activeNote: NoteListItem, notes: readonly NoteListItem[]) => {
    const activeId = activeNote.id;
    const backlinks: Link[] = [];
    const outgoingLinks: Link[] = [];
    for (const link of activeNote.links) {
      if (link.dir === "out" && link.id !== activeId) outgoingLinks.push(link);
    }
    for (const n of notes) {
      if (n.id === activeId) continue;
      for (const link of n.links) {
        if (link.dir === "out" && link.id === activeId) {
          backlinks.push({ id: n.id, dir: "in" });
          break;
        }
      }
    }
    return { backlinks, outgoingLinks };
  },
  sameLinkInputs,
);

function setDisplay(notes: readonly QuickSwitchDisplayBadge[], qsState: QuickSwitchState) {
  qsState.currentDisplayNotes = [...notes];
  qsState.activeIndex = 0;
  renderTitleList(qsState);
}

async function selectActive(
  qsState: Readonly<QuickSwitchState>,
  event?: KeyboardEvent | MouseEvent,
) {
  const { switchDialog } = useDialog("switchDialog");
  const selected = qsState.currentDisplayNotes[qsState.activeIndex];
  if (!selected) return;
  switchDialog.close();
  const isShift = !!event?.shiftKey;
  const section = selected.section;
  switch (section) {
    case "command": {
      if (!stateStore.get("activeId")) return;
      const { editor } = useCore("editor");
      void editorCommands[selected.commandKey]?.run(editor);
      return;
    }
    case "setting":
      void settingsCommands[selected.commandKey]?.run();
      return;
    case "images":
      return triggerFocusImageByHash(selected);
    case "tag":
      return triggerInsertNoteTag(selected, isShift);
    case "wikilink":
      return triggerInsertWikilink(selected);
    case "create":
      return triggerCreateNote(selected);
    case "search":
    case "recent":
    case "backlink":
    case "outgoing":
    case "related":
      return triggerNoteBadgeSelect(selected, isShift);
    case "fulltext":
      return triggerFtsBadgeSelect(selected);
    default:
      section satisfies never;
      return "";
  }
}

export {
  computeDisplayNotes,
  getAllCommands,
  getAllTags,
  selectActive,
  setDisplay,
  toDisplayBadges,
};
