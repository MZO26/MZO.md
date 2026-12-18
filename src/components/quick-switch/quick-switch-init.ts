import { appEvents } from "@/api/event-emitter";
import {
  computeDisplayNotes,
  getAllCommands,
  selectActive,
  setDisplay,
} from "@/components/quick-switch/quick-switch-actions";
import { handleListKeydown } from "@/components/quick-switch/quick-switch-navigation";
import { filterTitles } from "@/components/quick-switch/quick-switch-search";
import { setShortcuts } from "@/components/quick-switch/quick-switch-ui";
import { waitForFlush } from "@/notes/note-actions";
import { DEBOUNCE_MS } from "@/utils/constants";
import {
  closeOtherDialogs,
  createAsyncHandler,
  debounce,
  rendererLogger,
  waitForAnimations,
} from "@/utils/helpers";
import { useDialog } from "@/utils/registry";
import type { ImageItem, QuickSwitchDisplayBadge } from "@/utils/types";
import { type SearchQuery } from "@shared/schemas/note-schema";
import { APP_EVENTS } from "@shared/shared-constants";
import { stateStore } from "@shared/state";
import type { Editor } from "@tiptap/core";

export interface QuickSwitchState {
  activeIndex: number;
  currentDisplayNotes: readonly QuickSwitchDisplayBadge[];
  lastQuery: SearchQuery;
  cachedHashes: ImageItem[] | null;
}

function initQuickSwitcher(editor: Editor) {
  function createInitialQuickSwitchState(): QuickSwitchState {
    return {
      activeIndex: 0,
      currentDisplayNotes: [],
      lastQuery: "",
      cachedHashes: null,
    };
  }

  function resetQuickSwitchState() {
    Object.assign(qsState, createInitialQuickSwitchState());
  }

  const qsState: QuickSwitchState = createInitialQuickSwitchState();

  const { switchDialog, switchListEl, switchListSearchInput } = useDialog(
    "switchDialog",
    "switchListEl",
    "switchListSearchInput",
  );

  setShortcuts(switchDialog);

  async function toggleSwitcher(initialQuery: string = "") {
    const { activeId, isDirty } = stateStore.getState();
    if (activeId && isDirty) await waitForFlush(activeId);
    if (switchDialog.open) {
      switchDialog.close();
      return;
    }
    resetQuickSwitchState();
    switchListSearchInput.value = initialQuery;
    const defaults = initialQuery.startsWith(">")
      ? await getAllCommands(activeId, initialQuery, qsState)
      : await computeDisplayNotes();
    setDisplay(defaults, qsState);
    if (editor.isFocused) editor.commands.blur();
    await closeOtherDialogs(switchDialog);
    switchDialog.showModal();
    // wait for visibility transition to focus correctly
    await waitForAnimations(switchDialog);
    if (switchDialog.open) switchListSearchInput.focus();
  }

  const unsubAppEvents = appEvents.on(
    APP_EVENTS.TOGGLE_QUICK_SWITCH,
    () => void toggleSwitcher().catch(rendererLogger.appError),
  );

  const closeHandler = () => {
    filterTitles.invalidate();
    resetQuickSwitchState();
    switchListSearchInput.value = "";
  };

  const documentKeydownHandler = (event: KeyboardEvent) => {
    const isEscape = switchDialog.open && event.key === "Escape";
    const isCtrlP =
      (event.ctrlKey || event.metaKey) && !event.altKey && (event.key === "p" || event.key === "P");
    if (!isEscape && !isCtrlP) return;
    event.preventDefault();
    if (event.repeat) return;
    const initialQuery = isCtrlP && event.shiftKey ? ">" : "";
    void toggleSwitcher(initialQuery).catch(rendererLogger.appError);
  };

  const listClickHandler = (event: MouseEvent) => {
    if (!switchDialog.open) return;
    if (!(event.target instanceof Element)) return;
    const optionEl = event.target.closest<HTMLDivElement>("[data-index]");
    if (!optionEl?.dataset["index"]) return;
    qsState.activeIndex = Number(optionEl.dataset["index"]);
    void selectActive(qsState, event).catch(rendererLogger.appError);
  };

  const listKeydownHandler = createAsyncHandler(async (e: KeyboardEvent) =>
    handleListKeydown(e, qsState, switchDialog),
  );

  const debouncedTitleFilter = debounce((e: Event) => {
    if (!(e.target instanceof HTMLInputElement)) return;
    const value = (e.target.value ?? "").trim();
    void filterTitles(value, qsState).catch(rendererLogger.devLog);
  }, DEBOUNCE_MS.very_fast);

  switchDialog.addEventListener("close", closeHandler);
  switchListSearchInput.addEventListener("input", debouncedTitleFilter);
  document.addEventListener("keydown", listKeydownHandler);
  switchListEl.addEventListener("click", listClickHandler);
  document.addEventListener("keydown", documentKeydownHandler);

  return function unsubscribe() {
    unsubAppEvents();
    switchDialog.removeEventListener("close", closeHandler);
    switchListSearchInput.removeEventListener("input", debouncedTitleFilter);
    switchListEl.removeEventListener("click", listClickHandler);
    document.removeEventListener("keydown", listKeydownHandler);
    document.removeEventListener("keydown", documentKeydownHandler);
  };
}

export { initQuickSwitcher };
