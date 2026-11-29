import { keysOf } from "@/state/state";
import { createLogger } from "@shared/log";
import type { Id, NoteListItem } from "@shared/schemas/note-schema";

/** Application-wide logger for the renderer process (dev-aware via `import.meta.env.DEV`). */

export const rendererLogger = createLogger(import.meta.env.DEV);

type Debounced<Args extends unknown[], R> = {
  (...args: Args): void;
  cancel: () => void;
  flush: () => R | undefined;
};

/**
 * Trailing-edge debounce wrapper.
 *
 * Delays invocation of `fn` until `wait` ms have elapsed since the last
 * call. Repeated calls within the window reset the timer, so `fn` only
 * fires once things go quiet.
 *
 * Exposes two additional methods on the returned function:
 * - `.cancel()` – discards any pending invocation.
 * - `.flush()` – immediately invokes the pending call (if any) and returns its result.
 *
 * @param fn - The function to debounce.
 * @param wait - Delay in milliseconds.
 * @returns A debounced version of `fn` with `.cancel` and `.flush`.
 *
 * @example
 * const save = debounce(() => api.save(), 300);
 * input.addEventListener("input", () => save());
 * // … user stops typing …
 * setTimeout(() => save.flush(), 500); // force-execute if pending
 */

function debounce<A extends unknown[], R>(fn: (...args: A) => R, wait: number): Debounced<A, R> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: A | null = null;
  function cancel(): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    lastArgs = null;
  }
  function flush(): R | undefined {
    if (timer === null || lastArgs === null) return undefined;
    const args = lastArgs;
    cancel();
    return fn(...args);
  }
  const debounced = (...args: A): void => {
    lastArgs = args;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      const argsToUse = lastArgs;
      timer = null;
      lastArgs = null;
      if (argsToUse !== null) {
        fn(...argsToUse);
      }
    }, wait);
  };
  return Object.assign(debounced, { cancel, flush });
}
/**
 * Wraps an event callback so that only one invocation runs at a time.
 *
 * While a previous call is still in flight, subsequent events are
 * silently dropped. Errors thrown by the callback are logged via
 * `rendererLogger` and do not propagate further.
 *
 * @param callback - The async or sync handler to protect.
 * @returns A single-flight event handler for type `T`.
 *
 * @example
 * const handler = createAsyncHandler<CustomEvent<Item>>((e) => process(e.detail));
 * emitter.on("item", handler);
 */

function createAsyncHandler<T extends Event>(
  callback: (e: T) => Promise<void> | void,
): (e: T) => void {
  let isProcessing = false;
  return (e: T): void => {
    if (isProcessing) return;
    isProcessing = true;
    void (async () => {
      try {
        await callback(e);
      } catch (error) {
        rendererLogger.appError("[createAsyncHandler]: Failed to invoke callback", error);
      } finally {
        isProcessing = false;
      }
    })();
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForPaint(frames = 2): Promise<void> {
  for (let i = 0; i < frames; i++) {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }
}

/**
 * Wraps an async function with performance timing logs (dev-only).
 *
 * In production builds (`import.meta.env.DEV === false`) the original
 * function is returned as-is with zero overhead. In development, each
 * invocation is timed via `rendererLogger.time` / `timeEnd`. Errors are
 * logged and re-thrown.
 *
 * @param fn - The async function to instrument.
 * @returns The original function (prod) or a timed wrapper (dev).
 *
 * @example
 * const load = withPerformanceLog(fetchItems);
 * const items = await load("page-1"); // logs: "Invoking function fetchItems" 42ms
 */

function withPerformanceLog<A extends unknown[], T>(fn: (...args: A) => Promise<T>) {
  if (!import.meta.env.DEV) return fn;
  return async (...args: A): Promise<T> => {
    const timerLabel = `Invoking function ${fn.name}`;
    rendererLogger.time(timerLabel);
    try {
      const data = await fn(...args);
      rendererLogger.timeEnd(timerLabel);
      return data;
    } catch (error) {
      rendererLogger.timeEnd(timerLabel);
      rendererLogger.appError(`Error invoking function ${fn.name}`, error);
      throw error;
    }
  };
}

/** Creates a new guarded instance. Call `.invalidate()` to cancel all in-flight calls. */
/**
 * Wraps an async function so only the latest call can write results.
 *
 * Receives an `isStale()` guard – check it after every `await` before
 * touching shared state. Replaces the manual counter-capture-compare pattern.
 *
 * @example
 * const search = withLatestGuard(async (isStale, q) => {
 *   const results = await api.search(q);
 *   if (isStale()) return;
 *   render(results);
 * });
 *
 * // Cancel in-flight calls (e.g. panel closes):
 * search.invalidate();
 */

function withLatestGuard<A extends unknown[], T>(
  fn: (isStale: () => boolean, ...args: A) => Promise<T>,
) {
  let latestId = 0;
  const wrapped = (...args: A): Promise<T> => {
    const callId = ++latestId;
    return fn(() => callId !== latestId, ...args);
  };
  wrapped.invalidate = () => {
    ++latestId;
  };
  return wrapped;
}

/** Schedules a callback via `requestAnimationFrame`, collapsing rapid calls into one per frame. */
/**
 * Wraps a function so it executes at most once per animation frame.
 *
 * Rapid successive calls are coalesced – only the **latest** arguments
 * are passed to `fn` when the frame fires. Call `.cancel()` to discard
 * a pending frame and its queued args (e.g. on unmount or panel close).
 *
 * @example
 * const onResize = withRafSchedule((width: number, height: number) => {
 *   layout(width, height);
 * });
 *
 * window.addEventListener("resize", () => onResize(el.clientWidth, el.clientHeight));
 * // 30 resize events in one frame → layout() runs ONCE with the final dimensions
 *
 * // Discard pending work (e.g. component unmounts):
 * onResize.cancel();
 */

function withRafSchedule<A extends unknown[]>(fn: (...args: A) => void) {
  let rafId: number | null = null;
  let latestArgs: A | null = null;
  const scheduled = (...args: A): void => {
    latestArgs = args;
    if (rafId !== null) {
      rendererLogger.devLog("Early return. Callback id found");
      return;
    }
    rafId = requestAnimationFrame(() => {
      rafId = null;
      if (latestArgs !== null) {
        const argsToUse = latestArgs;
        latestArgs = null;
        fn(...argsToUse);
      }
    });
  };
  scheduled.cancel = (): void => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
      latestArgs = null;
    }
  };
  return scheduled;
}

/** Registry of registered cache-invalidation callbacks. */
const activeCaches = new Set<() => void>();

/**
 * Invokes every registered cache-invalidation callback.
 *
 * Intended as a global reset (on editor state reset) to
 * clear all memoized state across modules in one call.
 *
 * @example
 * // In a module that uses memoization:
 * activeCaches.add(() => myCache.clear());
 *
 * // Later, on logout:
 * clearAllMemoizedCaches();
 */

function clearAllMemoizedCaches() {
  activeCaches.forEach((clear) => clear());
}

/**
 * Single-entry memoization wrapper.
 *
 * Caches only the most recent call's result. On subsequent invocations,
 * arguments are compared via `equalFn` (shallow identity by default); if
 * they match, the cached result is returned without re-executing `fn`.
 *
 * A `.clear()` method is attached to the memoized function and also
 * registered globally in {@link activeCaches}.
 *
 * @param fn - The function to memoize.
 * @param equalFn - Custom argument-equality check; defaults to per-element `===` with length comparison.
 * @returns A memoized version of `fn` with an attached `.clear()` method.
 *
 * @example
 * const parse = memoize((json: string) => JSON.parse(json));
 * parse('{"a":1}'); // executes fn
 * parse('{"a":1}'); // cache hit – returns stored result
 * parse.clear();    // invalidate
 */

function memoize<A extends unknown[], R>(
  fn: (...args: A) => R,
  equalFn: (prev: A, next: A) => boolean = (prev, next) =>
    prev.length === next.length && next.every((val, i) => val === prev[i]),
) {
  let lastArgs: A | null = null;
  let lastResult: R | undefined;
  const clear = () => {
    lastArgs = null;
    lastResult = undefined;
  };
  activeCaches.add(clear);
  const memoized = (...args: A): R => {
    if (lastArgs && equalFn(lastArgs, args)) {
      rendererLogger.devLog("Returning old result");
      return lastResult as R;
    }
    lastArgs = args;
    lastResult = fn(...args);
    return lastResult;
  };
  memoized.clear = clear;
  return memoized;
}

function omitKeys<K extends Id, V>(
  record: Record<K, V>,
  keysToRemove: Set<Id> | Id,
): Partial<Record<K, V>> {
  const next: Partial<Record<K, V>> = {};
  for (const key of keysOf(record)) {
    const shouldRemove = keysToRemove instanceof Set ? keysToRemove.has(key) : key === keysToRemove;
    if (!shouldRemove && record[key] !== undefined) {
      next[key] = record[key];
    }
  }
  return next;
}

function compareNotes(a: NoteListItem, b: NoteListItem) {
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
  if (a.created_at > b.created_at) return -1;
  if (a.created_at < b.created_at) return 1;
  return a.title.localeCompare(b.title, undefined, {
    sensitivity: "accent",
    numeric: true,
  });
}

function getExtension(name: string) {
  const index = name.lastIndexOf(".");
  return index > 0 ? name.slice(index + 1).toLowerCase() : "";
}

async function showDialog(dialog: HTMLDialogElement) {
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), {
      once: true,
    });
    dialog.showModal();
  });
}

async function confirmWithDialog(
  dialog: HTMLDialogElement,
  titleEl: HTMLElement,
  title: string,
): Promise<boolean> {
  titleEl.textContent = title;
  dialog.returnValue = "";
  try {
    const result = await showDialog(dialog);
    return result === "confirm";
  } finally {
    void waitForAnimations(dialog)
      .then(() => {
        if (!dialog.open) {
          titleEl.textContent = "";
        }
      })
      .catch(rendererLogger.appError);
  }
}

async function closeOtherDialogs(except?: HTMLDialogElement) {
  const others = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].filter(
    (dialog) => dialog !== except,
  );
  for (const dialog of others) dialog.close("cancel");
  await Promise.all(others.map((dialog) => waitForAnimations(dialog)));
}

async function waitForAnimations(dialog: HTMLDialogElement) {
  await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
}

export {
  clearAllMemoizedCaches,
  closeOtherDialogs,
  compareNotes,
  confirmWithDialog,
  createAsyncHandler,
  debounce,
  getExtension,
  memoize,
  omitKeys,
  showDialog,
  sleep,
  waitForAnimations,
  waitForPaint,
  withLatestGuard,
  withPerformanceLog,
  withRafSchedule,
};
