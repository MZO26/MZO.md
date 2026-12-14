import { rendererLogger } from "@/utils/helpers";
import type { Id, Note, SearchQuery } from "@shared/schemas/note-schema";
import type { APP_EVENTS, EDITOR_EVENTS } from "@shared/shared-constants";

export type ErrorHandler = (message: string, error: unknown) => void;

export type ListenerMap<T> = {
  [K in keyof T]?: Listener<T[K]> | Listener<T[K]>[];
};

export type AppEventMap = CommandEventMap &
  Omit<Record<AppEventStrings, void>, keyof PayloadOverrides> &
  PayloadOverrides;

export type CommandEventMap = Record<EditorEventStrings, boolean>;

export type EditorEventStrings = (typeof EDITOR_EVENTS)[keyof typeof EDITOR_EVENTS];

type Listener<T> = (...args: [T] extends [void] ? [] : [payload: T]) => void;

type AppEventStrings = (typeof APP_EVENTS)[keyof typeof APP_EVENTS];

type PayloadOverrides = {
  [APP_EVENTS.APPLY_VIEW]: string;
  [APP_EVENTS.HANDLE_WIKILINK_CLICK]: { id: Id | null; title: Note["title"] };
  [APP_EVENTS.SYNC_EDITOR_SEARCH]: { query: SearchQuery };
};

class EventManager<T extends Record<string, unknown>> {
  private store = new Map<keyof T, Set<Function>>();
  private onError: ErrorHandler;

  constructor(onError: ErrorHandler = (msg, err) => console.error(msg, err)) {
    this.onError = onError;
  }

  public on<K extends keyof T>(event: K, cb: Listener<T[K]>) {
    let listeners = this.store.get(event);
    if (!listeners) {
      listeners = new Set();
      this.store.set(event, listeners);
    }
    listeners.add(cb);
    return () => this.off(event, cb);
  }

  public onMany(map: ListenerMap<T>) {
    const unsubs: (() => void)[] = [];
    const add = <K extends keyof T>(key: K, value: NonNullable<ListenerMap<T>[K]>) => {
      const callbacks = Array.isArray(value) ? value : [value];
      for (const cb of callbacks) {
        unsubs.push(this.on(key, cb));
      }
    };
    for (const key of Object.keys(map) as (keyof T)[]) {
      const value = map[key];
      if (value) add(key, value);
    }
    return () => {
      for (const unsub of unsubs) unsub();
      unsubs.length = 0;
    };
  }

  public once<K extends keyof T>(event: K, cb: Listener<T[K]>) {
    const wrapper: Listener<T[K]> = (...args) => {
      unsub();
      cb(...args);
    };
    const unsub = this.on(event, wrapper);
    return unsub;
  }

  public off<K extends keyof T>(event: K, cb: Listener<T[K]>) {
    const listeners = this.store.get(event);
    if (!listeners) return;
    listeners.delete(cb);
    if (listeners.size === 0) {
      this.store.delete(event);
    }
  }

  public emit<K extends keyof T>(event: K, ...args: [T[K]] extends [void] ? [] : [payload: T[K]]) {
    const listeners = this.store.get(event);
    if (!listeners || listeners.size === 0) return;
    for (const cb of new Set(listeners)) {
      Promise.try(() => cb(...args)).catch((error: unknown) => {
        this.onError(`[EventManager] Error in "${String(event)}":`, error);
      });
    }
  }

  public async emitAsync<K extends keyof T>(
    event: K,
    ...args: [T[K]] extends [void] ? [] : [payload: T[K]]
  ): Promise<void> {
    const listeners = this.store.get(event);
    if (!listeners || listeners.size === 0) return;
    const results = await Promise.allSettled(
      Array.from(listeners, (cb) => Promise.try(() => cb(...args))),
    );
    for (const result of results) {
      if (result.status === "rejected") {
        this.onError(`[EventManager] Async error in "${String(event)}":`, result.reason);
      }
    }
  }
}

export const appEvents = new EventManager<AppEventMap>((msg, error) =>
  rendererLogger.appError(msg, error),
);
