import { handleZoom } from "@/api/api";
import { appEvents } from "@/api/event-emitter";
import { stateStore } from "@/state/state";
import { createAsyncHandler } from "@/utils/helpers";
import { useCore } from "@/utils/registry";
import type { ShortcutToken } from "@/utils/types";
import { APP_EVENTS } from "@shared/shared-constants";

const IS_MAC: boolean = window.envAPI.isMac ?? navigator.userAgent.includes("Mac");

const KEY_LABELS: Record<ShortcutToken, string> = {
  mod: IS_MAC ? "⌘" : "Ctrl",
  alt: IS_MAC ? "⌥" : "Alt",
  shift: IS_MAC ? "⇧" : "Shift",
  backspace: IS_MAC ? "⌫" : "Backspace",
  tab: IS_MAC ? "⇥" : "Tab",
  enter: "↵",
};

function isFocusActive() {
  return stateStore.get("focus") === true;
}

function isSelectionActive() {
  return stateStore.get("selectionMode") === true;
}

function isEditorFocused(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return !!target.closest(".ProseMirror");
}

function initGlobalShortcuts() {
  const keydownHandler = createAsyncHandler(async (e: KeyboardEvent) => {
    if (!(e.target instanceof HTMLElement)) return;
    const { key, ctrlKey, metaKey } = e;
    const isMod = ctrlKey || metaKey;
    if (isMod && (key === "+" || key === "=")) {
      e.preventDefault();
      await handleZoom("in");
      return;
    }
    if (isMod && key === "-") {
      e.preventDefault();
      await handleZoom("out");
      return;
    }
    if (isMod && key === "0") {
      e.preventDefault();
      await handleZoom("reset");
      return;
    }
    if (isMod && key === ".") {
      e.preventDefault();
      appEvents.emit(APP_EVENTS.TOGGLE_TOOLBAR);
      return;
    }
    if (isMod && key === "o") {
      e.preventDefault();
      appEvents.emit(APP_EVENTS.TOGGLE_SIDEBAR);
      return;
    }
    if (isMod && key === "n") {
      e.preventDefault();
      await appEvents.emitAsync(APP_EVENTS.CREATE_NEW_NOTE);
      return;
    }
    if (isMod && key === "d") {
      e.preventDefault();
      await appEvents.emitAsync(APP_EVENTS.CREATE_NEW_DAILY_NOTE);
      return;
    }
    if (key === "F11") {
      e.preventDefault();
      appEvents.emit(APP_EVENTS.TOGGLE_FOCUS_MODE);
      return;
    }
    if (isMod && e.key === "s") {
      if (isEditorFocused(e.target)) return;
      e.preventDefault();
      appEvents.emit(APP_EVENTS.SET_SELECTION_MODE);
      return;
    }
    if (isSelectionActive() && key === "Backspace") {
      if (isEditorFocused(e.target)) return;
      e.preventDefault();
      await appEvents.emitAsync(APP_EVENTS.DELETE_SELECTED);
      return;
    }
    if (isSelectionActive() && isMod && key === "a") {
      if (isEditorFocused(e.target)) return;
      e.preventDefault();
      appEvents.emit(APP_EVENTS.SELECT_ALL_VISIBLE);
      return;
    }
    if (key === "Home" || key === "End") {
      const { editor, editorWrapper } = useCore("editor", "editorWrapper");
      const edge = key === "Home" ? "start" : "end";
      editor.chain().focus(edge).run();
      editorWrapper.scrollTop = edge === "start" ? 0 : editorWrapper.scrollHeight;
      return;
    }
    if (key === "Escape") {
      if (!(e.target instanceof HTMLElement)) return;
      const openDialog = document.querySelector<HTMLDialogElement>("dialog[open]");
      if (e.target.closest("dialog") || openDialog) {
        return;
      }
      if (isSelectionActive()) {
        e.preventDefault();
        appEvents.emit(APP_EVENTS.EXIT_SELECTION_MODE);
        return;
      }
      if (isFocusActive()) {
        e.preventDefault();
        appEvents.emit(APP_EVENTS.TOGGLE_FOCUS_MODE);
        return;
      }
    }
  });
  window.addEventListener("keydown", keydownHandler);
}

export {
  initGlobalShortcuts,
  IS_MAC,
  isEditorFocused,
  isFocusActive,
  isSelectionActive,
  KEY_LABELS,
};
