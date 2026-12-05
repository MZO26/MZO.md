import { processWithLimit } from "@electron/concurrent";
import db from "@electron/db/database";
import { mainLogger } from "@electron/handler/permission-handler";
import { AppBackendError, AppErrorCode } from "@shared/errors";
import { IMG_HASH_REGEX, type ImagePayload } from "@shared/schemas/image-schema";
import { ONE_MINUTE } from "@shared/shared-constants";
import { createHash } from "crypto";
import { app, shell } from "electron";
import type { Dirent } from "fs";
import fs from "fs/promises";
import path from "path";

type UniqueImageWrite = { filePath: string; imageBuffer: Buffer };

async function handleImageWriteMany(validatedData: ImagePayload[]) {
  const userDataPath = app.getPath("userData");
  const imagesFolder = path.join(userDataPath, "Images");
  await fs.mkdir(imagesFolder, { recursive: true });
  const prepared = validatedData.map((image) => {
    const imageBuffer = Buffer.from(image.imageData);
    const hash = createHash("sha256").update(imageBuffer).digest("hex");
    const fileName = `${hash}.${image.extension}`;
    return {
      imageSrc: `appimg:///${fileName}`,
      fileName,
      filePath: path.join(imagesFolder, fileName),
      imageBuffer,
    };
  });
  const uniqueWrites = new Map<string, UniqueImageWrite>();
  for (const item of prepared) {
    if (!uniqueWrites.has(item.fileName)) {
      uniqueWrites.set(item.fileName, {
        filePath: item.filePath,
        imageBuffer: item.imageBuffer,
      });
    }
  }
  await processWithLimit(
    uniqueWrites.values(),
    5,
    async ({ filePath, imageBuffer }: UniqueImageWrite) => {
      try {
        await fs.writeFile(filePath, imageBuffer, { flag: "wx" });
      } catch (error: unknown) {
        const err = error as NodeJS.ErrnoException;
        if (err.code !== "EEXIST") {
          throw new AppBackendError(AppErrorCode.FileWriteError);
        }
      }
    },
  );
  return prepared.map((item) => item.imageSrc);
}

async function removeUnusedImages(hashes: string[]) {
  if (hashes.length === 0) return;
  const userDataPath = app.getPath("userData");
  const imagesFolder = path.join(userDataPath, "Images");
  await fs.mkdir(imagesFolder, { recursive: true });
  await processWithLimit(hashes, 5, async (file) => {
    const filePath = path.join(imagesFolder, file);
    try {
      await shell.trashItem(filePath);
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === "ENOENT") return;
      mainLogger.appError(`Failed to delete image: ${file}`, error);
    }
  });
  if (hashes.length > 0) {
    mainLogger.devLog(`Cleaned up ${hashes.length} ${hashes.length > 1 ? "images" : "image"}`);
  }
}

async function imageSweep() {
  let dbImages: Set<string> = new Set();
  try {
    dbImages = db.getAllImages();
  } catch (error) {
    mainLogger.appError("[imageSweep]: Failed to retrieve image list from database.", error);
    return;
  }
  const userDataPath = app.getPath("userData");
  const imagesFolder = path.join(userDataPath, "Images");
  await fs.mkdir(imagesFolder, { recursive: true });
  let readDirResult: Dirent<string>[] = [];
  try {
    readDirResult = await fs.readdir(imagesFolder, { withFileTypes: true });
  } catch (error) {
    mainLogger.appError(
      `[imageSweep]: Failed to read directory ${imagesFolder}.\nStopping sweep`,
      error,
    );
    return;
  }
  const files = readDirResult.reduce(
    (acc, f) => (f.isFile() && IMG_HASH_REGEX.test(f.name) ? acc.add(f.name) : acc),
    new Set<string>(),
  );
  if (files.size === 0) {
    mainLogger.devLog("[imageSweep]: No valid image files found in Images folder. Skipping sweep.");
    return;
  }
  const diff = files.difference(dbImages);
  if (diff.size === 0) {
    mainLogger.devLog("[imageSweep]: No orphaned images found. Skipping sweep.");
    return;
  }
  const orphaned = diff
    .values()
    .filter((f) => !db.checkForExistence(f))
    .toArray();
  await processWithLimit(orphaned, 5, async (file) => {
    const filePath = path.join(imagesFolder, file);
    try {
      const { mtimeMs } = await fs.stat(filePath);
      if (Date.now() - mtimeMs < ONE_MINUTE) {
        mainLogger.devLog(
          `[imageSweep]: Skipping deletion of recently modified image at filepath: `,
          filePath,
        );
        return;
      }
      await shell.trashItem(filePath);
      mainLogger.devLog(`[imageSweep]: Deleted orphaned image at filepath: `, filePath);
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === "ENOENT") {
        mainLogger.devLog("[imageSweep] error code:", err.code);
        return;
      }
      mainLogger.appError(`Failed to delete image: ${file}`, error);
    }
  });
}

export { handleImageWriteMany, imageSweep, removeUnusedImages };
