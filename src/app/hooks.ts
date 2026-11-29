import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  watchEffect,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from "vue";

import type { StreamSnapshot } from "../api/stream";
import { loadTerminalConfig, TERMINAL_CONFIG_EVENT, type TerminalConfig } from "../lib/tailscaleSSH";

export const RECONNECT_GRACE_MS = 6500;

export function useStreamOutage(
  snapshot: MaybeRefOrGetter<StreamSnapshot<unknown>>,
  immediate: MaybeRefOrGetter<boolean>,
  graceMs = RECONNECT_GRACE_MS,
): ComputedRef<string | null> {
  const outage = ref<string | null>(null);
  let lastError = "";
  let timer: number | null = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  watchEffect(() => {
    const current = toValue(snapshot);
    const isImmediate = toValue(immediate);
    if (current.phase === "active") {
      cancel();
      if (outage.value !== null) {
        outage.value = null;
      }
    } else if (current.phase === "error") {
      lastError = current.error ?? "";
      if (isImmediate) {
        cancel();
      } else if (timer === null) {
        timer = window.setTimeout(() => {
          timer = null;
          outage.value = lastError;
        }, graceMs);
      }
    }
  });

  onScopeDispose(cancel);

  return computed(() => {
    const current = toValue(snapshot);
    return current.phase === "error" && toValue(immediate) ? (current.error ?? "") : outage.value;
  });
}

// Mobile visualViewport height stays fixed while the page rubber-band scrolls;
// offsetTop changes even though the keyboard remains anchored to the layout viewport.
export function useKeyboardInset(): Readonly<Ref<number>> {
  const inset = ref(0);
  const viewport = window.visualViewport;
  if (viewport) {
    const update = () => {
      const height = window.innerHeight - viewport.height;
      inset.value = height > 1 ? Math.round(height) : 0;
    };
    update();
    viewport.addEventListener("resize", update);
    onScopeDispose(() => viewport.removeEventListener("resize", update));
  }
  return inset;
}

export function useTerminalConfig(): Readonly<ShallowRef<TerminalConfig>> {
  const config = shallowRef<TerminalConfig>(loadTerminalConfig());
  const update = () => {
    config.value = loadTerminalConfig();
  };
  window.addEventListener("storage", update);
  window.addEventListener(TERMINAL_CONFIG_EVENT, update);
  onScopeDispose(() => {
    window.removeEventListener("storage", update);
    window.removeEventListener(TERMINAL_CONFIG_EVENT, update);
  });
  return config;
}

const escapeStack: (() => void)[] = [];

function useEscapeEntry(active: MaybeRefOrGetter<boolean>, onDismiss: () => void): void {
  watchEffect((onCleanup) => {
    if (!toValue(active)) {
      return;
    }
    const entry = () => onDismiss();
    escapeStack.push(entry);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && escapeStack[escapeStack.length - 1] === entry) {
        event.preventDefault();
        entry();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      const index = escapeStack.indexOf(entry);
      if (index >= 0) {
        escapeStack.splice(index, 1);
      }
      window.removeEventListener("keydown", onKeyDown);
    });
  });
}

export function useDismiss(
  target: MaybeRefOrGetter<HTMLElement | null>,
  open: MaybeRefOrGetter<boolean>,
  onDismiss: () => void,
): void {
  useEscapeEntry(open, onDismiss);
  watchEffect((onCleanup) => {
    if (!toValue(open)) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const el = toValue(target);
      if (el && !el.contains(event.target as Node)) {
        onDismiss();
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    onCleanup(() => window.removeEventListener("pointerdown", onPointerDown));
  });
}

export function usePendingValue<T>(
  serverValue: MaybeRefOrGetter<T>,
): [ComputedRef<T>, (pending: T | null) => void] {
  const pending = shallowRef<T | null>(null);

  watch(
    () => toValue(serverValue),
    (next) => {
      if (pending.value !== null && next === pending.value) {
        pending.value = null;
      }
    },
  );

  const value = computed(() => {
    const server = toValue(serverValue);
    if (pending.value !== null && server === pending.value) {
      return server;
    }
    return pending.value ?? server;
  });

  const setPending = (next: T | null) => {
    pending.value = next;
  };

  return [value, setPending];
}

// Failures are ignored: daemons predating the method reject with Unimplemented.
export function useUnaryOnce<T>(
  call: () => Promise<T>,
  enabled: MaybeRefOrGetter<boolean> = true,
): Readonly<ShallowRef<T | null>> {
  const value = shallowRef<T | null>(null);
  watchEffect((onCleanup) => {
    if (!toValue(enabled) || value.value !== null) {
      return;
    }
    let stale = false;
    call().then(
      (result) => {
        if (!stale) {
          value.value = result;
        }
      },
      () => {},
    );
    onCleanup(() => {
      stale = true;
    });
  });
  return value;
}

export function useStreamingAction(): {
  running: Readonly<Ref<boolean>>;
  error: Readonly<Ref<string>>;
  reportError: (message: string) => void;
  start: (run: (signal: AbortSignal) => Promise<void>) => void;
  stop: () => void;
} {
  const running = ref(false);
  const error = ref("");
  let controller: AbortController | null = null;

  onScopeDispose(() => {
    controller?.abort();
    controller = null;
  });

  const start = (run: (signal: AbortSignal) => Promise<void>) => {
    controller?.abort();
    const nextController = new AbortController();
    controller = nextController;
    running.value = true;
    error.value = "";
    void run(nextController.signal)
      .catch((streamError: unknown) => {
        if (!nextController.signal.aborted) {
          error.value = String(streamError);
        }
      })
      .finally(() => {
        if (controller === nextController) {
          running.value = false;
        }
      });
  };

  const stop = () => {
    controller?.abort();
    running.value = false;
  };

  const reportError = (message: string) => {
    error.value = message;
  };

  return { running, error, reportError, start, stop };
}
