import { checkBeforeInsert, isSystemTag } from "@/components/editor/editor-actions";
import { truncateTitle } from "@/components/editor/editor-generators";
import { applyView, restoreSidebarScope } from "@/components/sidebar/sidebar-views";
import { findImagePosByHash } from "@/extensions/overrides/image/image";
import { handleCreateNote, handleSelectNote } from "@/notes/note-actions";
import { SYSTEM_TAG_BY_LABEL } from "@/utils/constants";
import { useCore, useDialog } from "@/utils/registry";
import { showToast } from "@/utils/toast";
import type {
  ImageItem,
  NoteSectionBadge,
  QuickSwitchDisplayBadge,
  QuickSwitchFullTextItem,
  TagSectionBadge,
  WikilinkSectionBadge,
} from "@/utils/types";
import { createGlobalSpinner } from "@/utils/ui";
import { settingsStore, stateStore } from "@shared/state";

async function triggerInsertNoteTag(selected: Readonly<TagSectionBadge>, isShift: boolean) {
  const activeTag = settingsStore.get("active_tag");
  const systemTag = Object.hasOwn(SYSTEM_TAG_BY_LABEL, selected.title)
    ? SYSTEM_TAG_BY_LABEL[selected.title]
    : undefined;
  const clickedTag = systemTag ?? selected.title.replace(/^#/, "");
  const isSystem = isSystemTag(clickedTag);
  const isNew = selected.count === 0 && !isSystem;
  if ((isNew || isShift) && !isSystem) {
    const { editor } = useCore("editor");
    if (!checkBeforeInsert(editor)) {
      showToast("Tags aren't allowed inside code", { type: "info" });
      return;
    }
    const normalized = selected.title.replace(/[#\s]+/g, "").toLowerCase();
    if (!normalized) return;
    if (normalized.startsWith("_")) {
      showToast('Tags starting with "_" are reserved', { type: "info" });
      return;
    }
    const pos = editor.state.selection.to;
    editor.chain().focus().insertNoteTag({ from: pos, to: pos, id: normalized }).run();
    return;
  }
  await applyView(activeTag === clickedTag ? null : clickedTag);
  return;
}

function triggerInsertWikilink(selected: Readonly<WikilinkSectionBadge>) {
  const { editor } = useCore("editor");
  if (!checkBeforeInsert(editor)) {
    showToast("Links aren't allowed inside code", { type: "info" });
    return;
  }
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

async function triggerFtsBadgeSelect(selected: Readonly<QuickSwitchFullTextItem>) {
  const { switchListSearchInput } = useDialog("switchListSearchInput");
  const normalized = switchListSearchInput.value.trim() ?? "";
  const loading = createGlobalSpinner();
  await loading.wrap(() =>
    handleSelectNote(selected.id, {
      snippet: selected.snippet,
      query: normalized,
    }),
  );
  await restoreSidebarScope();
  return;
}

async function triggerNoteBadgeSelect(selected: Readonly<NoteSectionBadge>, isShift: boolean) {
  if (isShift) {
    const { switchListSearchInput } = useDialog("switchListSearchInput");
    const { editor } = useCore("editor");
    const rawTitle = switchListSearchInput.value.trim();
    if (!rawTitle) return;
    await handleCreateNote({
      activeTitle: truncateTitle(rawTitle),
      shouldNavigate: true,
    });
    editor.commands.focus();
    await restoreSidebarScope();
    return;
  }
  if (stateStore.get("activeId") === selected.id) return;
  const loading = createGlobalSpinner();
  await loading.wrap(() => handleSelectNote(selected.id));
  await restoreSidebarScope();
  return;
}

function triggerFocusImageByHash(selected: Readonly<ImageItem>) {
  const { editor } = useCore("editor");
  const pos = findImagePosByHash(editor, selected.hash);
  if (pos !== null) {
    editor.chain().focus().setNodeSelection(pos).scrollIntoView().run();
  }
  return;
}

async function triggerCreateNote(selected: Readonly<QuickSwitchDisplayBadge>) {
  const rawTitle = selected.title.trim();
  if (!rawTitle) return;
  const { editor } = useCore("editor");
  await handleCreateNote({
    activeTitle: truncateTitle(rawTitle),
    shouldNavigate: true,
  });
  editor.commands.focus();
  await restoreSidebarScope();
  return;
}

export {
  triggerCreateNote,
  triggerFocusImageByHash,
  triggerFtsBadgeSelect,
  triggerInsertNoteTag,
  triggerInsertWikilink,
  triggerNoteBadgeSelect,
};
