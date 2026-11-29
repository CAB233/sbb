import {
  computed,
  onScopeDispose,
  readonly,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from "vue";

import { normalizeServerUrl } from "../api/config";
import { useI18n } from "../app/i18n";
import { probeServerReachable } from "../lib/reachability";

export type ReachabilityStatus = "idle" | "checking" | "online" | "offline";

export interface Reachability {
  status: ReachabilityStatus;
  error: string | null;
}

const DEBOUNCE_MS = 300;
const PROBE_TIMEOUT_MS = 8000;

export function useServerReachability(
  url: MaybeRefOrGetter<string>,
  secret: MaybeRefOrGetter<string>,
): Readonly<Ref<Reachability>> {
  const { t, language } = useI18n();
  const normalized = computed(() => normalizeServerUrl(toValue(url)));
  const state = ref<Reachability>({ status: "idle", error: null });
  let firstRun = true;
  let cleanupCurrent: (() => void) | null = null;

  const stopCurrent = () => {
    cleanupCurrent?.();
    cleanupCurrent = null;
  };

  watch(
    () => [normalized.value, toValue(secret), language.value] as const,
    ([nextUrl, nextSecret, nextLang]) => {
      stopCurrent();
      const immediate = firstRun;
      firstRun = false;

      if (nextUrl === "") {
        state.value = { status: "idle", error: null };
        return;
      }

      let cancelled = false;
      state.value = { status: "checking", error: null };
      const controller = new AbortController();
      let timeout: ReturnType<typeof setTimeout> | undefined;

      const debounce = setTimeout(() => {
        timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
        probeServerReachable(
          { id: "", name: "", url: nextUrl, secret: nextSecret },
          nextLang,
          controller.signal,
        )
          .then(() => {
            if (!cancelled) {
              state.value = { status: "online", error: null };
            }
          })
          .catch((probeError: unknown) => {
            if (cancelled) {
              return;
            }
            const message = controller.signal.aborted
              ? t("Connection timed out after {seconds} seconds", {
                  seconds: PROBE_TIMEOUT_MS / 1000,
                })
              : probeError instanceof Error
                ? probeError.message
                : String(probeError);
            state.value = { status: "offline", error: message };
          })
          .finally(() => {
            if (timeout !== undefined) {
              clearTimeout(timeout);
            }
          });
      }, immediate ? 0 : DEBOUNCE_MS);

      cleanupCurrent = () => {
        cancelled = true;
        clearTimeout(debounce);
        if (timeout !== undefined) {
          clearTimeout(timeout);
        }
        controller.abort();
      };
    },
    { immediate: true },
  );

  onScopeDispose(stopCurrent);

  return readonly(state) as Readonly<Ref<Reachability>>;
}
