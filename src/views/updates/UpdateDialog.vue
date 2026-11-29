<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";

import { formatBytes } from "../../api/format";
import type {
  DesktopHost,
  DesktopUpdateInfo,
  DesktopUpdateInstallResult,
  DesktopUpdatesState,
} from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import GitHubMarkdown from "../../components/GitHubMarkdown.vue";
import { AppButton, AppDialog, AppSpinner } from "../../components/ui";
import styles from "../UpdateViews.module.css";
import { closeUpdateDialog } from "./updateState";

defineOptions({ inheritAttrs: false });

const { modelValue, host, info, state } = defineProps<{
  modelValue: boolean;
  host: DesktopHost;
  info: DesktopUpdateInfo | null;
  state: DesktopUpdatesState;
}>();

const { t } = useI18n();
const elevationReason = shallowRef<Exclude<DesktopUpdateInstallResult, "started"> | null>(null);
const elevating = shallowRef(false);
const lastInfo = shallowRef<DesktopUpdateInfo | null>(info);

let unmounted = false;
onBeforeUnmount(() => {
  unmounted = true;
});

watch(
  () => info,
  (next) => {
    if (next !== null) {
      lastInfo.value = next;
    }
  },
  { immediate: true },
);

watch(
  () => modelValue,
  (open) => {
    if (!open) {
      elevationReason.value = null;
    }
  },
);

const displayInfo = computed(() => info ?? lastInfo.value);
const busy = computed(() => state.downloading || state.installing || elevating.value);
const progressIndeterminate = computed(() => state.installing || state.downloadProgress <= 0);
const downloadProgress = computed(() => Math.round(state.downloadProgress * 100));
const signerMismatch = computed(() => elevationReason.value === "signer-mismatch");

function requestClose() {
  if (!busy.value) {
    closeUpdateDialog();
  }
}

function onMainUpdateModelValue(next: boolean) {
  if (!next) {
    requestClose();
  }
}

function onElevationUpdateModelValue(next: boolean) {
  if (!next && !elevating.value) {
    elevationReason.value = null;
  }
}

function install() {
  const currentHost = host;
  void currentHost.updates
    .downloadAndInstall()
    .then((result) => {
      if (!unmounted && host === currentHost && result !== "started") {
        elevationReason.value = result;
      }
    })
    .catch((error: unknown) => {
      if (!unmounted && host === currentHost) {
        showError(error);
      }
    });
}

function installWithElevation() {
  const currentHost = host;
  elevating.value = true;
  void currentHost.updates
    .installWithElevation()
    .then((launched) => {
      if (!unmounted && host === currentHost && !launched) {
        elevationReason.value = null;
      }
    })
    .catch((error: unknown) => {
      if (!unmounted && host === currentHost) {
        showError(error);
      }
    })
    .finally(() => {
      if (!unmounted && host === currentHost) {
        elevating.value = false;
      }
    });
}
</script>

<template>
  <AppDialog
    :model-value="modelValue && displayInfo !== null && elevationReason === null"
    :title="t('Check Update')"
    :content-class="styles.updateDialog"
    :close-on-click-modal="!busy"
    :close-on-escape="!busy"
    @update:model-value="onMainUpdateModelValue"
  >
    <template v-if="displayInfo !== null">
      <p class="dialog-message">
        {{ t("New version available: {version}", { version: displayInfo.versionName }) }}
        <template v-if="displayInfo.fileSize > 0">
          ({{ formatBytes(displayInfo.fileSize) }})
        </template>
      </p>

      <div v-if="displayInfo.releaseNotes !== ''" :class="styles.releaseNotes">
        <GitHubMarkdown :text="displayInfo.releaseNotes" />
      </div>

      <div v-if="busy" :class="styles.progressRow">
        <AppSpinner
          type="linear"
          :progress="progressIndeterminate ? null : state.downloadProgress"
          :size="6"
          :aria-label="t(state.installing ? 'Installing...' : 'Downloading...')"
          :aria-valuemin="0"
          :aria-valuemax="100"
          :aria-valuenow="progressIndeterminate ? undefined : downloadProgress"
        />
      </div>

      <div class="row-actions dialog-actions">
        <AppButton :href="displayInfo.releaseURL" target="_blank" rel="noreferrer">
          {{ t("View Release") }}
        </AppButton>
        <span :class="styles.actionsSpacer" />
        <AppButton :disabled="busy" @click="requestClose">
          {{ t("Cancel") }}
        </AppButton>
        <AppButton variant="primary" :disabled="busy" @click="install">
          {{ t("Update") }}
        </AppButton>
      </div>
    </template>
  </AppDialog>

  <AppDialog
    :model-value="modelValue && elevationReason !== null"
    :title="t(signerMismatch ? 'Signature mismatch' : 'Not a newer version')"
    :close-on-click-modal="!elevating"
    :close-on-escape="!elevating"
    @update:model-value="onElevationUpdateModelValue"
  >
    <p class="dialog-message">
      {{
        t(
          signerMismatch
            ? "The new version is signed differently from the current application. Do you want to continue installing?"
            : "This installer is not newer than the current application. Do you want to continue installing?",
        )
      }}
    </p>
    <div class="row-actions dialog-actions">
      <AppButton :disabled="elevating" @click="onElevationUpdateModelValue(false)">
        {{ t("Cancel") }}
      </AppButton>
      <AppButton variant="danger" :disabled="elevating" @click="installWithElevation">
        {{ t("Continue") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
