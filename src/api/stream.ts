import { Code, ConnectError } from "@connectrpc/connect";
import {
  shallowReadonly,
  shallowRef,
  toValue,
  watchEffect,
  type MaybeRefOrGetter,
  type ShallowRef,
} from "vue";

export type StreamPhase = "connecting" | "active" | "error";

export interface StreamSnapshot<T> {
  phase: StreamPhase;
  error?: string;
  errorCode?: Code;
  data: T;
}

export interface StreamContext<T> {
  signal: AbortSignal;
  update(updater: (data: T) => T): void;
}

export function describeError(error: unknown): { message: string; code?: Code } {
  if (error instanceof ConnectError) {
    return { message: error.rawMessage, code: error.code };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  return { message: String(error) };
}

export function isTerminalCode(code: Code | undefined): boolean {
  return (
    code === Code.Unimplemented ||
    code === Code.NotFound ||
    code === Code.Unauthenticated ||
    code === Code.PermissionDenied
  );
}

export class StreamStore<T> {
  private listeners = new Set<() => void>();
  private snapshot: StreamSnapshot<T>;
  private controller: AbortController | null = null;
  private skipBackoff = false;
  private wakeBackoff: (() => void) | null = null;
  private flushHandle: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private createInitial: () => T,
    private runStream: (context: StreamContext<T>) => Promise<void>,
    private resetOnReconnect = false,
  ) {
    this.snapshot = { phase: "connecting", data: createInitial() };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.start();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stop();
      }
    };
  };

  getSnapshot = (): StreamSnapshot<T> => this.snapshot;

  retryNow = (): void => {
    this.skipBackoff = true;
    this.wakeBackoff?.();
  };

  reconnectNow = (): void => {
    if (this.listeners.size === 0) {
      return;
    }
    this.stop();
    this.start();
  };

  private setSnapshot(next: StreamSnapshot<T>) {
    this.snapshot = next;
    if (this.flushHandle === null) {
      this.flushHandle = setTimeout(() => {
        this.flushHandle = null;
        for (const listener of this.listeners) {
          listener();
        }
      });
    }
  }

  private start() {
    const controller = new AbortController();
    this.controller = controller;
    this.skipBackoff = false;
    void this.loop(controller.signal);
  }

  private stop() {
    this.controller?.abort();
    this.controller = null;
    if (this.flushHandle !== null) {
      clearTimeout(this.flushHandle);
      this.flushHandle = null;
    }
  }

  private async loop(signal: AbortSignal) {
    let attempt = 0;
    while (!signal.aborted) {
      const data = this.resetOnReconnect ? this.createInitial() : this.snapshot.data;
      if (this.snapshot.phase !== "error") {
        this.setSnapshot({ phase: "connecting", data });
      } else if (this.resetOnReconnect) {
        this.setSnapshot({ ...this.snapshot, data });
      }
      try {
        await this.runStream({
          signal,
          update: (updater) => {
            attempt = 0;
            this.setSnapshot({ phase: "active", data: updater(this.snapshot.data) });
          },
        });
      } catch (error) {
        if (signal.aborted) {
          return;
        }
        const described = describeError(error);
        this.setSnapshot({
          ...this.snapshot,
          phase: "error",
          error: described.message,
          errorCode: described.code,
        });
        if (isTerminalCode(described.code)) {
          return;
        }
      }
      attempt += 1;
      await this.backoff(Math.min(1000 * attempt, 5000), signal);
      if (this.skipBackoff) {
        this.skipBackoff = false;
        attempt = 0;
      }
    }
  }

  private backoff(durationMs: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      if (signal.aborted || this.skipBackoff) {
        resolve();
        return;
      }
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", finish);
        this.wakeBackoff = null;
        resolve();
      };
      const timer = setTimeout(finish, durationMs);
      signal.addEventListener("abort", finish, { once: true });
      this.wakeBackoff = finish;
    });
  }
}

export interface UseStreamOptions<T> {
  enabled?: MaybeRefOrGetter<boolean>;
  fallback?: () => T;
}

export function useStream<T>(
  store: MaybeRefOrGetter<StreamStore<T>>,
  options?: UseStreamOptions<T>,
): Readonly<ShallowRef<StreamSnapshot<T>>>;
export function useStream<T>(
  store: MaybeRefOrGetter<StreamStore<T> | null>,
  options: UseStreamOptions<T> & { fallback: () => T },
): Readonly<ShallowRef<StreamSnapshot<T>>>;
export function useStream<T>(
  store: MaybeRefOrGetter<StreamStore<T> | null>,
  options?: UseStreamOptions<T>,
): Readonly<ShallowRef<StreamSnapshot<T>>> {
  const resolveIdle = (): StreamSnapshot<T> => {
    if (options?.fallback) {
      return { phase: "connecting", data: options.fallback() };
    }
    const current = toValue(store);
    if (current !== null) {
      return current.getSnapshot();
    }
    throw new Error("useStream requires a fallback when store can be null");
  };

  const initialEnabled = options?.enabled === undefined ? true : toValue(options.enabled);
  const initialStore = initialEnabled ? toValue(store) : null;
  const snapshot = shallowRef<StreamSnapshot<T>>(
    initialEnabled && initialStore !== null ? initialStore.getSnapshot() : resolveIdle(),
  );

  watchEffect((onCleanup) => {
    const enabled = options?.enabled === undefined ? true : toValue(options.enabled);
    if (!enabled) {
      snapshot.value = resolveIdle();
      return;
    }
    const current = toValue(store);
    if (current === null) {
      snapshot.value = resolveIdle();
      return;
    }
    snapshot.value = current.getSnapshot();
    const unsubscribe = current.subscribe(() => {
      snapshot.value = current.getSnapshot();
    });
    onCleanup(unsubscribe);
  });

  return shallowReadonly(snapshot);
}
