import { getNotesWithImages } from "@/api/api";
import { handleSidebarChange } from "@/components/sidebar/sidebar-ui";
import { handleUpdateSettings } from "@/settings/setting-actions";
import { SYSTEM_TAGS } from "@/utils/constants";
import { compareNotes, rendererLogger } from "@/utils/helpers";
import { useUI } from "@/utils/registry";
import type { SidebarParams } from "@/utils/types";
import type { Id, NoteListItem } from "@shared/schemas/note-schema";
import { noteStore, settingsStore, stateStore } from "@shared/state";

let sidebarUpdatePending = false;

function matchesActiveTag(note: NoteListItem, activeTag: string | null): boolean {
  if (activeTag === null) return true;
  if (activeTag === SYSTEM_TAGS.UNTAGGED) return note.tags.length === 0;
  return note.tags.includes(activeTag);
}

async function getMatchingImageIds() {
  const matching = await getNotesWithImages();
  if (!matching.success) {
    rendererLogger.appError(
      "[getMatchingImageIds]: Failed to get notes with images",
      matching.error,
    );
    return [];
  }
  return matching.data;
}

async function computeIdsForTagView(
  notes: readonly NoteListItem[],
  tag: string | null,
): Promise<Id[]> {
  const imageIds =
    tag === SYSTEM_TAGS.WITH_IMAGES ? new Set<Id>(await getMatchingImageIds()) : null;
  const ids: Id[] = [];
  for (const note of notes) {
    const matches = imageIds !== null ? imageIds.has(note.id) : matchesActiveTag(note, tag);
    if (matches) {
      ids.push(note.id);
    }
  }
  return ids;
}

function selectSidebarNotes(
  visibleIds: readonly Id[],
  noteIndex: Map<Id, NoteListItem>,
): readonly NoteListItem[] {
  const result: NoteListItem[] = [];
  for (const id of visibleIds) {
    const note = noteIndex.get(id);
    if (note !== undefined) {
      result.push(note);
    }
  }
  return result.sort(compareNotes);
}

async function applyView(nextTag: string | null, newState?: readonly NoteListItem[]) {
  const activeTag = stateStore.get("activeTag");
  if (activeTag === nextTag) {
    rendererLogger.devLog("[applyView]: Same tag. Early return guard activated");
    return;
  }
  stateStore.setState({ activeTag: nextTag });
  await handleUpdateSettings({ active_tag: nextTag });
  await restoreSidebarScope(newState);
}

async function restoreSidebarScope(newState?: readonly NoteListItem[]) {
  const activeTag = stateStore.get("activeTag");
  const notes = newState ?? noteStore.getState().notes;
  const visibleIds = await computeIdsForTagView(notes, activeTag);
  if (stateStore.get("activeTag") !== activeTag) return;
  noteStore.setState({ visibleIds });
}

function getSidebarParams(): SidebarParams {
  const { activeId, activeTag } = stateStore.getState();
  const { visibleIds, noteIndex } = noteStore.getState();
  const display = settingsStore.get("note_item_display");
  const visibleNotes = selectSidebarNotes(visibleIds, noteIndex);
  return {
    visibleNotes,
    activeId,
    activeTag,
    display,
  };
}

function createNoteUpdater() {
  let element: HTMLDivElement | null = null;
  return function updateNoteCount(count: number) {
    const { sidebarHeader } = useUI("sidebarHeader");
    element ??= sidebarHeader.querySelector<HTMLDivElement>(".note-count");
    if (!element) return;
    element.textContent = `Notes: ${count}`;
  };
}

const updateNoteCount = createNoteUpdater();

function sidebarListener() {
  if (sidebarUpdatePending) return;
  sidebarUpdatePending = true;
  queueMicrotask(() => {
    sidebarUpdatePending = false;
    const next = getSidebarParams();
    updateNoteCount(next.visibleNotes.length);
    rendererLogger.devLog("Sidebar change");
    handleSidebarChange(next);
  });
}

export { applyView, restoreSidebarScope, sidebarListener };
