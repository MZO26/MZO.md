import { initEditor } from "@/components/editor/editor-init";
import { requireElement } from "@/utils/ui";
import type { AppSettings } from "@shared/schemas/store-schema";
import type { Editor } from "@tiptap/core";

interface AppRegistry {
  ui: Partial<UIRegistry>;
  core: Partial<CoreRegistry>;
  template: Partial<TemplateRegistry>;
  dialog: Partial<DialogRegistry>;
}

interface CoreRegistry {
  editor: Editor;
  appContainer: HTMLDivElement;
  sidebar: HTMLDivElement;
  sidebarContainer: HTMLDivElement;
  editorWrapper: HTMLDivElement;
  editorContainer: HTMLDivElement;
}

interface UIRegistry {
  wordCountEl: HTMLSpanElement;
  charCountEl: HTMLSpanElement;
  readingTime: HTMLSpanElement;
  sidebarHeader: HTMLDivElement;
  selectionFooter: HTMLDivElement;
  inputWrapperEditor: HTMLDivElement;
  searchInputEditor: HTMLInputElement;
  replaceInputWrapper: HTMLDivElement;
  replaceInputEditor: HTMLInputElement;
  searchCount: HTMLSpanElement;
  chevronButton: HTMLButtonElement;
  searchPrev: HTMLButtonElement;
  searchNext: HTMLButtonElement;
  replaceOne: HTMLButtonElement;
  replaceAll: HTMLButtonElement;
}

interface TemplateRegistry {
  // editor empty state template and view
  editorEmptyStateTemplate: HTMLTemplateElement;
  editorView: HTMLDivElement;
  // sidebar empty state template
  sidebarEmptyStateTemplate: HTMLTemplateElement;
  // note item template
  noteItemTemplate: HTMLTemplateElement;
}

interface DialogRegistry {
  // delete dialog
  deleteDialog: HTMLDialogElement;
  // settings dialog
  settingsDialog: HTMLDialogElement;
  settingsContainer: HTMLDivElement;
  // quick switcher dialog
  switchDialog: HTMLDialogElement;
  switchListEl: HTMLDivElement;
  switchListSearchInput: HTMLInputElement;
  // math dialog
  mathDialog: HTMLDialogElement;
  mathInput: HTMLTextAreaElement;
  // lightbox dialog
  lightboxDialog: HTMLDialogElement;
  lightboxContent: HTMLDivElement;
}

type RegistryState = {
  [K in keyof AppRegistry]: Partial<AppRegistry[K]>;
};

// set settings to empty object to avoid undefined errors, will be populated in app.ts on startup
const registry: RegistryState = {
  core: {},
  ui: {},
  template: {},
  dialog: {},
};

function fromRegistry<T extends keyof AppRegistry>(registryKey: T) {
  return function <const K extends readonly [keyof AppRegistry[T], ...(keyof AppRegistry[T])[]]>(
    ...keys: K
  ): Required<Readonly<Pick<AppRegistry[T], K[number]>>> {
    const result: Record<PropertyKey, unknown> = {};
    const entryObject = registry[registryKey];
    for (const key of keys) {
      const item = entryObject[key];
      if (!item) {
        throw new Error(`Element "${String(key)}" is missing from the registry.`);
      }
      result[key] = item;
    }
    return result as Required<Readonly<Pick<AppRegistry[T], K[number]>>>;
  };
}

function toRegistry<T extends keyof AppRegistry>(registryKey: T) {
  return function (...entries: readonly AppRegistry[T][]) {
    Object.assign(registry[registryKey], ...entries);
  };
}

function initCoreRegistry(settings: Readonly<AppSettings>) {
  toRegistry("core")({
    appContainer: requireElement<HTMLDivElement>(".app-container"),
    sidebar: requireElement<HTMLDivElement>(".notes-container"),
    sidebarContainer: requireElement<HTMLDivElement>(".sidebar-container"),
    editor: initEditor(settings),
    editorWrapper: requireElement<HTMLDivElement>("#editor"),
    editorContainer: requireElement<HTMLDivElement>(".editor-container"),
  });
}

function initUIRegistry() {
  toRegistry("ui")({
    wordCountEl: requireElement<HTMLSpanElement>("#word-count"),
    charCountEl: requireElement<HTMLSpanElement>("#char-count"),
    readingTime: requireElement<HTMLSpanElement>("#reading-time"),
    sidebarHeader: requireElement<HTMLDivElement>(".sidebar-header"),
    inputWrapperEditor: requireElement<HTMLDivElement>(".input-wrapper-editor"),
    searchInputEditor: requireElement<HTMLInputElement>(".search-input-editor"),
    replaceInputWrapper: requireElement<HTMLInputElement>(".input-wrapper-editor-replace"),
    replaceInputEditor: requireElement<HTMLInputElement>(".replace-input-editor"),
    searchCount: requireElement<HTMLSpanElement>(".search-count"),
    chevronButton: requireElement<HTMLButtonElement>(".input-wrapper-chevron"),
    searchPrev: requireElement<HTMLButtonElement>(".search-prev"),
    searchNext: requireElement<HTMLButtonElement>(".search-next"),
    replaceOne: requireElement<HTMLButtonElement>(".replace-one"),
    replaceAll: requireElement<HTMLButtonElement>(".replace-all"),
  });
}

function initTemplateRegistry() {
  toRegistry("template")({
    editorEmptyStateTemplate: requireElement<HTMLTemplateElement>("#editor-empty-state-template"),
    editorView: requireElement<HTMLDivElement>(".editor-view"),
    sidebarEmptyStateTemplate: requireElement<HTMLTemplateElement>("#sidebar-empty-state-template"),
    noteItemTemplate: requireElement<HTMLTemplateElement>("#note-item-template"),
  });
}

function initDialogRegistry() {
  toRegistry("dialog")({
    deleteDialog: requireElement<HTMLDialogElement>("#delete-dialog"),
    switchDialog: requireElement<HTMLDialogElement>(".quick-switch-dialog"),
    switchListSearchInput: requireElement<HTMLInputElement>(".search-input-quick-switch"),
    switchListEl: requireElement<HTMLDivElement>(".quick-switch-list"),
    mathDialog: requireElement<HTMLDialogElement>(".math-dialog"),
    mathInput: requireElement<HTMLTextAreaElement>("#math-input"),
    lightboxDialog: requireElement<HTMLDialogElement>("#lightbox-dialog"),
    lightboxContent: requireElement<HTMLDivElement>(".lightbox-content"),
  });
}

/**
 * Accesses DOM elements and the editor instance from the core registry.
 *
 * @param keys - One or more keys from {@link CoreRegistry}.
 * @returns A readonly object with the requested entries.
 * @throws If any key has not been registered yet (see {@link initCoreRegistry}).
 *
 * @example
 * const { editor, appContainer } = useCore("editor", "appContainer");
 */

const useCore = fromRegistry("core");

/**
 * Accesses UI elements (counters, inputs, layout sections) from the UI registry.
 *
 * @param keys - One or more keys from {@link UIRegistry}.
 * @returns A readonly object with the requested entries.
 * @throws If any key has not been registered yet (see {@link initUIRegistry}).
 *
 * @example
 * const { wordCountEl, searchInput } = useUI("wordCountEl", "searchInput");
 */

const useUI = fromRegistry("ui");

/**
 * Accesses `<template>` elements and the editor view from the template registry.
 *
 * @param keys - One or more keys from {@link TemplateRegistry}.
 * @returns A readonly object with the requested entries.
 * @throws If any key has not been registered yet (see {@link initTemplateRegistry}).
 *
 * @example
 * const { noteItemTemplate } = useTemplates("noteItemTemplate");
 */

const useTemplates = fromRegistry("template");

/**
 * Accesses `<dialog>` elements and their inner controls from the dialog registry.
 *
 * @param keys - One or more keys from {@link DialogRegistry}.
 * @returns A readonly object with the requested entries.
 * @throws If any key has not been registered yet (see {@link initDialogRegistry}).
 *
 * @example
 * const { switchDialog, mathInput } = useDialog("switchDialog", "mathInput");
 */

const useDialog = fromRegistry("dialog");

export {
  initCoreRegistry,
  initDialogRegistry,
  initTemplateRegistry,
  initUIRegistry,
  useCore,
  useDialog,
  useTemplates,
  useUI,
  type TemplateRegistry,
};
