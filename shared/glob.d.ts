import type { ElectronAPI, EnvAPI, NoteAPI, StoreAPI } from "@shared/shared-types";

declare global {
  interface Window {
    envAPI: EnvAPI;
    electronAPI: ElectronAPI;
    noteAPI: NoteAPI;
    storeAPI: StoreAPI;
  }
}
