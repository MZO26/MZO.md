import { AppBackendError, AppErrorCode } from "@shared/errors";
import type { LogArgs, LogSource } from "@shared/shared-types";
import { app } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { format } from "node:util";

interface LoggingState {
  writeChain: Promise<void>;
}

const LoggingAppState: LoggingState = {
  writeChain: Promise.resolve(),
};

const MAX_LOG_SIZE_BYTES = 5 * 1024 * 1024;

async function rotateIfNeeded(filePath: string) {
  try {
    const stat = await fs.stat(filePath);
    if (stat.size >= MAX_LOG_SIZE_BYTES) {
      await fs.rename(filePath, `${filePath}.old`);
    }
  } catch {}
}

function writeErrorLog(source: LogSource, args: LogArgs) {
  const line = `[${new Date().toISOString()}] [${source.toUpperCase()}] ${format(...args)}\n`;
  LoggingAppState.writeChain = LoggingAppState.writeChain
    .then(async () => {
      const logDir = app.getPath("logs");
      const filePath = path.join(logDir, "errors.log");
      await fs.mkdir(logDir, { recursive: true });
      await rotateIfNeeded(filePath);
      await fs.appendFile(filePath, line, "utf-8");
    })
    .catch((error: unknown) => {
      console.error("[LogFileWriter Error]:", error);
    });
}

async function flushLogs(timeoutMs: number) {
  try {
    await withTimeout(LoggingAppState.writeChain, timeoutMs);
  } catch (error: unknown) {
    console.error("[LogFileWriter Flush Error]:", error);
  }
}

async function withTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new AppBackendError(AppErrorCode.CancelledOperation));
    }, timeoutMs);
  });
  try {
    return await Promise.race([task, timeoutPromise]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

function serializeArg(arg: unknown) {
  if (arg instanceof Error) return arg.stack ?? arg.message;
  if (typeof arg === "string") return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

export { flushLogs, serializeArg, writeErrorLog };
