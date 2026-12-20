import { AppBackendError, AppErrorCode } from "@shared/errors";
import type { Id } from "@shared/schemas/note-schema";
import { UNTITLED } from "@shared/shared-constants";

/**
 * Processes items from any iterable with a bounded concurrency limit,
 * preserving result order.
 *
 * Spawns at most `concurrency` async workers that pull items from a shared
 * iterator. Each result is written to its sequential index position, so the
 * returned array mirrors the iteration order of the input.
 *
 * @template T - Type of each input item.
 * @template R - Type of each processed result.
 *
 * @param items - Any iterable collection (Array, Set, Map, custom iterator).
 * @param concurrency - Maximum number of in-flight `processItem` calls (must be a positive integer ≥ 1).
 * @param processItem - Async callback invoked for each item; receives the item
 *   and its 0-based position in iteration order.
 * @returns A fully-resolved array of results in the same order as the input iterable.
 * @throws {AppBackendError} If `concurrency` is not a positive integer
 *   (thrown with error code `CancelledOperation`).
 *
@example
 * ```ts
 * const paths = ["./report.pdf", "./invoice.pdf", "./notes.txt"];
 * // buffers[0] ↔ "./report.pdf", buffers[1] ↔ "./invoice.pdf", …
 * const buffers = await processWithLimit(paths, 2, async (p) => fs.readFile(p));
 * ```
 */

async function processWithLimit<T, R>(
  items: Iterable<T>,
  concurrency: number,
  processItem: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1)
    throw new AppBackendError(AppErrorCode.CancelledOperation);
  const list = Array.from(items);
  const results = new Array<R>(list.length);

  let nextIndex = 0;
  let aborted = false;

  async function worker() {
    try {
      while (!aborted && nextIndex < list.length) {
        const index = nextIndex++;
        const next = list[index] as T;
        results[index] = await processItem(next, index);
      }
    } catch (error: unknown) {
      aborted = true;
      throw error;
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, list.length) }, () => worker());
  const settled = await Promise.allSettled(workers);
  const failed = settled.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed) {
    throw failed.reason instanceof AppBackendError
      ? failed.reason
      : new AppBackendError(AppErrorCode.UnknownError, failed.reason);
  }
  return results;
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

const PROTOCOL = "mzo";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function getUriContent(id: Id, title: string) {
  const url = new URL(`${PROTOCOL}://open`);
  url.searchParams.set("note", id);
  const uri = url.toString();
  const html = `<a href="${escapeHtml(uri)}">${escapeHtml(title || UNTITLED)}</a>`;
  return { uri, html };
}

export { getUriContent, processWithLimit, PROTOCOL, withTimeout };
