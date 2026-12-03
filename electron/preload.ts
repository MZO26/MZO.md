import { envAPI, electronAPI, noteAPI, storeAPI } from "@electron/preload-api";
import { contextBridge } from "electron";

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld("env", envAPI);
    contextBridge.exposeInMainWorld("electronAPI", electronAPI);
    contextBridge.exposeInMainWorld("noteAPI", noteAPI);
    contextBridge.exposeInMainWorld("storeAPI", storeAPI);
  } catch (error) {
    console.error("[PRELOAD]: Failed to load preload:", error);
    throw error;
  }
}
