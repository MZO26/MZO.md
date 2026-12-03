import type { ElectronAPI, EnvAPI, NoteAPI, StoreAPI } from "@electron/preload-api";

declare global {
  interface Window {
    envAPI: EnvAPI;
    electronAPI: ElectronAPI;
    noteAPI: NoteAPI;
    storeAPI: StoreAPI;
  }
}
