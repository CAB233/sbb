<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import { MiuixSnackbarHost, showSnackbar } from "miuix-vue";

import type { DaemonApi } from "../../api/daemon";
import { isHttpUrl } from "../../api/format";
import { loadDisableDeprecatedWarnings } from "../../app/deprecatedWarnings";
import { dismissError, useCurrentError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import type { DeprecatedWarning } from "../../gen/daemon/started_service_pb";
import { AppButton, AppDialog } from "../ui";

defineOptions({ inheritAttrs: false });

const { api, started } = defineProps<{
  api: DaemonApi | null;
  started: boolean;
}>();

const { t } = useI18n();

// Deprecated Warnings Gate (always-mounted AppDialog with 300ms stagger)
const deprecatedWarnings = shallowRef<DeprecatedWarning[]>([]);
const warningIndex = shallowRef(0);
const warningDialogOpen = shallowRef(false);
const displayedWarning = shallowRef<DeprecatedWarning | null>(null);
let warningTimer: number | null = null;

function clearWarningTimer() {
  if (warningTimer !== null) {
    clearTimeout(warningTimer);
    warningTimer = null;
  }
}

onBeforeUnmount(clearWarningTimer);

watch(
  () => [api, started] as const,
  ([currentApi, isStarted], _prev, onCleanup) => {
    clearWarningTimer();
    deprecatedWarnings.value = [];
    warningIndex.value = 0;
    warningDialogOpen.value = false;
    if (currentApi === null || !isStarted || loadDisableDeprecatedWarnings()) {
      return;
    }
    let stale = false;
    currentApi
      .getDeprecatedWarnings()
      .then((list) => {
        if (!stale && !loadDisableDeprecatedWarnings() && list.length > 0) {
          deprecatedWarnings.value = list;
          warningIndex.value = 0;
          displayedWarning.value = list[0];
          warningDialogOpen.value = true;
        }
      })
      .catch(() => {});
    onCleanup(() => {
      stale = true;
    });
  },
  { immediate: true },
);

function dismissCurrentWarning() {
  if (!warningDialogOpen.value) {
    return;
  }
  warningDialogOpen.value = false;
  clearWarningTimer();
  warningTimer = window.setTimeout(() => {
    warningTimer = null;
    const nextIndex = warningIndex.value + 1;
    warningIndex.value = nextIndex;
    const next = deprecatedWarnings.value[nextIndex] ?? null;
    if (next !== null) {
      displayedWarning.value = next;
      warningDialogOpen.value = true;
    }
  }, 300);
}

function onWarningDialogUpdate(open: boolean) {
  if (!open) {
    dismissCurrentWarning();
  }
}

// Global Error Dialog (always-mounted AppDialog)
const currentError = useCurrentError();
const displayedError = shallowRef("");

watch(
  currentError,
  (next) => {
    if (next !== null) {
      displayedError.value = next;
    }
  },
  { immediate: true },
);

const errorDialogOpen = computed({
  get: () => currentError.value !== null,
  set: (open: boolean) => {
    if (!open && currentError.value !== null) {
      dismissError();
    }
  },
});

function copyCurrentError() {
  const message = displayedError.value;
  if (message === "") {
    return;
  }
  void Promise.resolve()
    .then(() => navigator.clipboard.writeText(message))
    .then(() => {
      void showSnackbar({ message: t("Copy"), duration: "short" });
    })
    .catch(() => {});
}
</script>

<template>
  <AppDialog
    :model-value="warningDialogOpen"
    :title="t('Deprecated Warning')"
    @update:model-value="onWarningDialogUpdate"
  >
    <p class="dialog-message">
      {{ displayedWarning?.message }}
    </p>
    <div class="dialog-actions-equal">
      <AppButton @click="dismissCurrentWarning">
        {{ t("Ok") }}
      </AppButton>
      <AppButton
        v-if="displayedWarning !== null && isHttpUrl(displayedWarning.migrationLink)"
        variant="primary"
        :href="displayedWarning.migrationLink"
        target="_blank"
        rel="noreferrer"
        @click="dismissCurrentWarning"
      >
        {{ t("Documentation") }}
      </AppButton>
    </div>
  </AppDialog>

  <AppDialog
    v-model="errorDialogOpen"
    :title="t('Error')"
  >
    <p class="dialog-message">
      {{ displayedError }}
    </p>
    <div class="dialog-actions-equal">
      <AppButton @click="copyCurrentError">
        {{ t("Copy") }}
      </AppButton>
      <AppButton
        variant="primary"
        @click="dismissError"
      >
        {{ t("Ok") }}
      </AppButton>
    </div>
  </AppDialog>

  <MiuixSnackbarHost />
</template>
