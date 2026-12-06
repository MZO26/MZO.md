import type { LogArgs } from "@shared/shared-types";

function createLogger(isDev: boolean, onError?: (args: LogArgs) => void) {
  const logError = console.error.bind(console, "[ERROR]");
  return {
    devLog: isDev ? console.log.bind(console, "[DEV]") : () => {},
    stateLog: isDev ? console.log.bind(console, "%c[DEV] %s") : () => {},
    appError: onError
      ? (...args: LogArgs) => {
          logError(...args);
          onError(args);
        }
      : (...args: LogArgs) => logError(...args),
    time: isDev ? console.time.bind(console) : () => {},
    timeEnd: isDev ? console.timeEnd.bind(console) : () => {},
    groupCollapsed: isDev ? console.groupCollapsed.bind(console) : () => {},
    groupEnd: isDev ? console.groupEnd.bind(console) : () => {},
  };
}

export { createLogger };
