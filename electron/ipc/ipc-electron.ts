import { buildContextMenu } from "@electron/context-menu";
import db from "@electron/db/database";
import { handleImageWriteMany } from "@electron/fs/fs-image";
import { serializeArg, writeErrorLog } from "@electron/fs/fs-log";
import { buildMcpConfig } from "@electron/handler/mcp-config-handler";
import { processUrl } from "@electron/handler/navigation-handler";
import { mainLogger } from "@electron/handler/permission-handler";
import { IPC_CHANNELS } from "@electron/ipc/ipc-channels";
import {
  checkRateLimit,
  LIMITS,
  validateSender,
  validation,
  withErrorHandling,
} from "@electron/ipc/ipc-validation";
import { getTitleBarOverlay, initTheme } from "@electron/titlebar";
import { AppBackendError, AppErrorCode } from "@shared/errors";
import { ExternalUrlSchema, isMenuType } from "@shared/schemas/electron-schema";
import { ImagePayloadsSchema } from "@shared/schemas/image-schema";
import { BoolSchema } from "@shared/schemas/note-schema";
import { StoreSchema } from "@shared/schemas/store-schema";
import { app, BrowserWindow, clipboard, ipcMain, shell } from "electron";

function registerElectronIpc() {
  ipcMain.on(IPC_CHANNELS.SHOW_CONTEXT_MENU, (e, type: unknown, payload: unknown) => {
    try {
      validateSender(e);
    } catch {
      return;
    }
    if (!checkRateLimit(IPC_CHANNELS.SHOW_CONTEXT_MENU, LIMITS.READ_LIGHT)) return;
    if (!isMenuType(type)) return;
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return;
    try {
      const menu = buildContextMenu(win, type, payload);
      if (menu) menu.popup({ window: win });
    } catch (error) {
      mainLogger.appError("Context menu failed", error);
    }
  });

  ipcMain.on(IPC_CHANNELS.WRITE_LOG, (e, payload: unknown) => {
    try {
      validateSender(e);
    } catch {
      return;
    }
    if (!checkRateLimit(IPC_CHANNELS.WRITE_LOG, LIMITS.WRITE_LIGHT)) return;
    if (!Array.isArray(payload) || payload.length === 0) return;
    const serialized = payload.slice(0, 5).map((item) => serializeArg(item).slice(0, 10_000));
    const [message, ...meta] = serialized;
    if (message === undefined) return;
    writeErrorLog("renderer", [message, ...meta]);
  });

  ipcMain.handle(
    IPC_CHANNELS.COPY_MCP_CONFIG,
    withErrorHandling(async (e, allowAll: unknown) => {
      validateSender(e);
      if (!checkRateLimit(IPC_CHANNELS.COPY_MCP_CONFIG, LIMITS.READ_LIGHT))
        throw new AppBackendError(AppErrorCode.RateLimitError);
      const validatedData = validation(BoolSchema, allowAll);
      const dbPath = db.pathDb();
      const json = buildMcpConfig(dbPath, validatedData);
      return await clipboard.writeText(json);
    }),
  );

  ipcMain.handle(
    IPC_CHANNELS.OPEN_EXTERNAL,
    withErrorHandling(async (e, url: unknown) => {
      validateSender(e);
      if (!checkRateLimit(IPC_CHANNELS.OPEN_EXTERNAL, LIMITS.READ_LIGHT))
        throw new AppBackendError(AppErrorCode.RateLimitError);
      const validatedData = validation(ExternalUrlSchema, url);
      const decision = processUrl(validatedData);
      switch (decision) {
        case "allow":
          const error = await shell.openPath(validatedData);
          return error === "";
        case "external":
          await shell.openExternal(validatedData);
          return true;
        case "block":
          return false;
        default:
          decision satisfies never;
          return false;
      }
    }),
  );

  ipcMain.handle(
    IPC_CHANNELS.OPEN_APP_PATH,
    withErrorHandling(async (e) => {
      validateSender(e);
      if (!checkRateLimit(IPC_CHANNELS.OPEN_APP_PATH, LIMITS.READ_LIGHT))
        throw new AppBackendError(AppErrorCode.RateLimitError);
      const userDataPath = app.getPath("userData");
      const error = await shell.openPath(userDataPath);
      return error === "";
    }),
  );

  ipcMain.handle(
    IPC_CHANNELS.SET_THEME,
    withErrorHandling((e, theme: unknown, focus?: unknown) => {
      validateSender(e);
      if (!checkRateLimit(IPC_CHANNELS.SET_THEME, LIMITS.WRITE_LIGHT))
        throw new AppBackendError(AppErrorCode.RateLimitError);
      const validTheme = validation(StoreSchema.shape["theme"], theme);
      const resolvedTheme = initTheme(validTheme);
      const isFocus = typeof focus === "boolean" && focus === true;
      const windowTheme = getTitleBarOverlay(resolvedTheme, isFocus);
      for (const window of BrowserWindow.getAllWindows()) {
        window.setBackgroundColor(windowTheme.backgroundColor);
        if (typeof window.setTitleBarOverlay === "function") {
          window.setTitleBarOverlay(windowTheme.overlayOptions);
        }
      }
      return resolvedTheme;
    }),
  );

  ipcMain.handle(
    IPC_CHANNELS.APP_PIN,
    withErrorHandling((e) => {
      validateSender(e);
      if (!checkRateLimit(IPC_CHANNELS.APP_PIN, LIMITS.WRITE_LIGHT))
        throw new AppBackendError(AppErrorCode.RateLimitError);
      const win = BrowserWindow.fromWebContents(e.sender);
      if (!win || win.isDestroyed()) return false;
      const isCurrentlyPinned = win.isAlwaysOnTop();
      const nextState = !isCurrentlyPinned;
      if (win.isMinimized()) {
        win.restore();
      }
      win.setAlwaysOnTop(nextState, "floating");
      if (process.platform === "darwin") {
        win.setVisibleOnAllWorkspaces(nextState, {
          visibleOnFullScreen: nextState,
        });
      }
      return nextState;
    }),
  );

  ipcMain.handle(
    IPC_CHANNELS.WRITE_IMAGE,
    withErrorHandling(async (e, payload) => {
      validateSender(e);
      if (!checkRateLimit(IPC_CHANNELS.WRITE_IMAGE, LIMITS.WRITE_HEAVY))
        throw new AppBackendError(AppErrorCode.RateLimitError);
      const validatedData = validation(ImagePayloadsSchema, payload);
      return await handleImageWriteMany(validatedData);
    }),
  );
  mainLogger.devLog("[registerIpc]: Electron IPC registered");
}

export { registerElectronIpc };
