import { mainLogger } from "@electron/handler/permission-handler";
import { processWithLimit } from "@electron/helpers";
import { validation } from "@electron/ipc/ipc-validation";
import { AppBackendError, AppErrorCode } from "@shared/errors";
import { FileNameSchema, type ExportRequest } from "@shared/schemas/request-schema";
import fs from "fs";
import { randomUUID } from "node:crypto";
import { open, rename, unlink } from "node:fs/promises";
import path from "path";

const RETRYABLE_ERRORS = new Set(["EBUSY", "EPERM", "EACCES"]);

function withRetry<A extends unknown[], T>(fn: (...args: A) => Promise<T>, retries: number = 2) {
  if (!Number.isInteger(retries) || retries <= 0) return fn;
  return async (...args: A): Promise<T> => {
    const start = 100;
    const gr = 1.5;
    for (let i = 0; i <= retries; i++) {
      try {
        return await fn(...args);
      } catch (error: unknown) {
        const err = error as NodeJS.ErrnoException;
        if (i < retries && err.code && RETRYABLE_ERRORS.has(err.code)) {
          mainLogger.devLog(`Encountered ${err.code} during operation. Retrying...`);
          const timeout = start * Math.pow(gr, i);
          await new Promise((resolve) => setTimeout(resolve, timeout));
          continue;
        }
        throw error;
      }
    }
    mainLogger.appError("[withRetry]: Encountered unknown error");
    throw new AppBackendError(AppErrorCode.UnknownError);
  };
}

async function writeAtomic(targetPath: string, content: string | Buffer<ArrayBufferLike>) {
  const tempPath = `${targetPath}.${randomUUID()}.tmp`;
  try {
    const file = await open(tempPath, "wx");
    try {
      await file.writeFile(content);
      await file.datasync();
    } finally {
      await file.close();
    }
    await rename(tempPath, targetPath);
  } catch (error) {
    await unlink(tempPath).catch((error: unknown) => {
      const err = error as NodeJS.ErrnoException;
      if (err.code !== "ENOENT")
        mainLogger.appError("[writeAtomic]: Failed to delete temp file", err);
    });
    throw error;
  }
}

async function sanitizeExportString(
  content: ExportRequest["content"],
  assetsDir: string,
  internalImgDir: string,
) {
  const fileNames = new Set<string>();
  const portableContent = content.replace(/appimg:\/\/\/([^"' )>\s]+)/g, (_match, fileName) => {
    fileNames.add(fileName);
    return `assets/${fileName}`;
  });
  if (fileNames.size > 0) {
    await fs.promises.mkdir(assetsDir, { recursive: true });
    await processWithLimit(fileNames.values(), 5, async (fileName) => {
      const internalPath = path.join(internalImgDir, fileName);
      const exportPath = path.join(assetsDir, fileName);
      try {
        await fs.promises.copyFile(internalPath, exportPath, fs.constants.COPYFILE_EXCL);
      } catch (error: unknown) {
        const err = error as NodeJS.ErrnoException;
        if (err.code === "EEXIST") return;
        if (err.code !== "ENOENT") {
          mainLogger.appError("[sanitizeExportString]: Failed to copy file", err.code);
        }
      }
    });
  }
  return portableContent;
}

async function sanitizeImportString(
  importedContent: string,
  importedFileDir: string,
  internalImgDir: string,
) {
  const fileNames = new Set<string>();
  const internalContent = importedContent.replace(
    /(?:\.\/)?assets\/([^"' )>\s]+)/g,
    (_match, fileName) => {
      fileNames.add(fileName);
      return `appimg:///${fileName}`;
    },
  );
  if (fileNames.size > 0) {
    await processWithLimit(fileNames.values(), 5, async (fileName) => {
      const sourceImagePath = path.join(importedFileDir, "assets", fileName);
      const destImagePath = path.join(internalImgDir, fileName);
      try {
        await fs.promises.copyFile(sourceImagePath, destImagePath, fs.constants.COPYFILE_EXCL);
      } catch (error) {
        const err = error as NodeJS.ErrnoException;
        if (err.code === "EEXIST") return;
        if (err.code !== "ENOENT")
          mainLogger.appError("[sanitizeImportString]: Failed to copy file:", err.code);
      }
    });
  }
  return internalContent;
}

async function getFilePath(
  targetDirectory: string,
  payload: {
    fileName: string;
    extension: ExportRequest["extension"];
  },
) {
  const extension = payload.extension ?? "md";
  const safeTitle = validation(FileNameSchema, payload.fileName);
  const newFileName = `${safeTitle}.${extension}`;
  const absoluteFilePath = path.resolve(targetDirectory, newFileName);
  const inside = await isInsideDirectory(targetDirectory, absoluteFilePath);
  if (!inside) throw new AppBackendError(AppErrorCode.FileWriteError);
  return absoluteFilePath;
}

async function isInsideDirectory(
  baseDir: string,
  absoluteFilePath: string,
  options: { skipBaseRealpath?: boolean } = {},
): Promise<boolean> {
  try {
    const basePath = options.skipBaseRealpath
      ? path.resolve(baseDir)
      : await fs.promises.realpath(baseDir);
    let targetPath: string;
    try {
      targetPath = await fs.promises.realpath(absoluteFilePath);
    } catch (error: unknown) {
      const err = error as NodeJS.ErrnoException;
      if (err.code !== "ENOENT") throw err;
      const parentReal = await fs.promises.realpath(path.dirname(absoluteFilePath));
      targetPath = path.join(parentReal, path.basename(absoluteFilePath));
    }
    const relative = path.relative(basePath, targetPath);
    const inside = !(
      relative === "" ||
      relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    );
    return inside;
  } catch {
    return false;
  }
}

function isInsideDirectorySync(
  baseDir: string,
  absoluteFilePath: string,
  options: { skipBaseRealpath?: boolean } = {},
): boolean {
  try {
    const basePath = options.skipBaseRealpath ? baseDir : fs.realpathSync(baseDir);
    let targetPath: string;
    try {
      targetPath = fs.realpathSync(absoluteFilePath);
    } catch (error: unknown) {
      const err = error as NodeJS.ErrnoException;
      if (err.code !== "ENOENT") throw err;
      const parentReal = fs.realpathSync(path.dirname(absoluteFilePath));
      targetPath = path.join(parentReal, path.basename(absoluteFilePath));
    }
    const relative = path.relative(basePath, targetPath);
    const inside = !(
      relative === "" ||
      relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    );
    return inside;
  } catch {
    return false;
  }
}

function dedupeFileNames(payload: ExportRequest[]) {
  const usedNames = new Set<string>();
  const updatedPayload: ExportRequest[] = [];
  for (const p of payload) {
    let fileName = p.fileName;
    if (usedNames.has(fileName.toLowerCase())) {
      const dotIndex = fileName.lastIndexOf(".");
      const stem = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
      const extension = dotIndex > 0 ? fileName.slice(dotIndex) : "";
      let count = 1;
      do {
        fileName = `${stem} (${count})${extension}`;
        count++;
      } while (usedNames.has(fileName.toLowerCase()));
    }
    usedNames.add(fileName.toLowerCase());
    updatedPayload.push({ ...p, fileName });
  }
  return updatedPayload;
}

export {
  dedupeFileNames,
  getFilePath,
  isInsideDirectory,
  isInsideDirectorySync,
  sanitizeExportString,
  sanitizeImportString,
  withRetry,
  writeAtomic,
};
