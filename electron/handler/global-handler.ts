import { mainLogger } from "@electron/handler/permission-handler";

type GlobalErrorHandlingOptions = {
  ignore?: string[];
};

const isIgnored = (message: string, ignore: string[]) =>
  ignore.some((pattern) => message.includes(pattern));

const toErrorMessage = (value: unknown) => (value instanceof Error ? value.message : String(value));

function setupGlobalErrorHandling({ ignore = [] }: GlobalErrorHandlingOptions = {}) {
  process.on("unhandledRejection", (reason) => {
    const message = toErrorMessage(reason);
    if (isIgnored(message, ignore)) return;
    mainLogger.appError("[Unhandled Promise Rejection]:", reason);
  });
  process.on("uncaughtException", (error) => {
    const message = toErrorMessage(error);
    if (isIgnored(message, ignore)) return;
    mainLogger.appError("[Uncaught Exception]:", error);
  });
}

export { setupGlobalErrorHandling };
