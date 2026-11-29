import {
  onScopeDispose,
  readonly,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from "vue";

import type { DesktopHost, DesktopUpdatesState } from "../../app/desktop";
import { showError } from "../../app/errorStore";

const updateDialogVisible = ref(false);

/** Open the global desktop update dialog. */
export function openUpdateDialog(): void {
  updateDialogVisible.value = true;
}

/** Close the global desktop update dialog. */
export function closeUpdateDialog(): void {
  updateDialogVisible.value = false;
}

/** Reactive visibility flag for the global desktop update dialog. */
export function useUpdateDialogVisible(): Readonly<Ref<boolean>> {
  return readonly(updateDialogVisible);
}

/** Subscribe to and fetch the desktop host's update state reactively. */
export function useUpdatesState(
  host: MaybeRefOrGetter<DesktopHost>,
): Readonly<ShallowRef<DesktopUpdatesState | null>> {
  const state = shallowRef<DesktopUpdatesState | null>(null);

  let cleanupCurrent: (() => void) | null = null;
  const stopCurrent = () => {
    cleanupCurrent?.();
    cleanupCurrent = null;
  };

  watch(
    () => toValue(host),
    (currentHost) => {
      stopCurrent();
      state.value = null;
      let stale = false;
      let pushed = false;

      const unsubscribe = currentHost.updates.onStateChanged((value) => {
        if (!stale) {
          pushed = true;
          state.value = value;
        }
      });

      currentHost.updates
        .state()
        .then((value) => {
          if (!stale && !pushed) {
            state.value = value;
          }
        })
        .catch(showError);

      cleanupCurrent = () => {
        stale = true;
        unsubscribe();
      };
    },
    { immediate: true },
  );

  onScopeDispose(stopCurrent);

  return readonly(state);
}
