import db from "@electron/db/database";
import { mainLogger } from "@electron/handler/permission-handler";
import { getUriContent, PROTOCOL } from "@electron/helpers";
import { IPC_CHANNELS } from "@electron/ipc/ipc-channels";
import { isNoteID, type Id } from "@shared/schemas/note-schema";
import { clipboard, ClipboardItem, type BrowserWindow } from "electron";

interface LinkState {
  rendererReady: boolean;
  queued: Id | null;
  pendingUrl: string | null;
}

const LinkAppState: LinkState = {
  rendererReady: false,
  queued: null,
  pendingUrl: null,
};

function handleUrl(win: BrowserWindow, raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return;
  }
  if (url.protocol !== `${PROTOCOL}:`) return;
  if (url.hostname !== "open") return;
  const id = url.searchParams.get("note");
  if (!id || !isNoteID(id)) return;
  const idCheck = db.checkForNotes([id]);
  if (!idCheck) return;
  if (!win || !LinkAppState.rendererReady) {
    LinkAppState.queued = id;
    return;
  }
  win.webContents.send(IPC_CHANNELS.TRIGGER_OPEN_NOTE_URI, id);
}

async function copyNoteLinks(ids: Id[]) {
  try {
    const notes = db.checkForNotes(ids);
    if (notes.size === 0) return;
    const entries = Array.from(notes, ([id, title]) => getUriContent(id, title));
    await clipboard.write([
      new ClipboardItem({
        "text/plain": entries.map((e) => e.uri).join("\n"),
        "text/html": entries.map((e) => e.html).join("<br>"),
      }),
    ]);
  } catch (error: unknown) {
    mainLogger.appError("[copyNoteLinks]: Copy failed:", error);
  }
}

export { copyNoteLinks, handleUrl, LinkAppState };
