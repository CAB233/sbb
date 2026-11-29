<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import {
  MiuixBasicComponent,
  MiuixCard,
  MiuixSmallTitle,
  MiuixSwitchPreference,
} from "miuix-vue";

import { formatBytes } from "../../api/format";
import { useStream } from "../../api/stream";
import { useApi } from "../../app/context";
import {
  loadDisableDeprecatedWarnings,
  saveDisableDeprecatedWarnings,
} from "../../app/deprecatedWarnings";
import { useLocalDesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import {
  AppButton,
  AppDialog,
  AppMenuItem,
  AppSpinner,
  ContextMenuPopover,
  useContextMenu,
} from "../../components/ui";
import { ServiceStatus_Type } from "../../gen/daemon/started_service_pb";
import styles from "../SettingsView.module.css";
import SettingsPageHeader from "./SettingsPageHeader.vue";

const { t } = useI18n();
const host = useLocalDesktopHost();
const api = useApi();
const serviceStatus = useStream(() => api.value.serviceStatus);

const coreVersion = shallowRef<string | null>(null);
const securitySettings = shallowRef<{ available: boolean; insecureModeEnabled: boolean } | null>(
  null,
);
const savingInsecureMode = shallowRef(false);
const dataSize = shallowRef<number | "unavailable" | null>(null);
const disableWarnings = shallowRef(loadDisableDeprecatedWarnings());
const confirming = shallowRef(false);
const busy = shallowRef(false);

const {
  point: copyPoint,
  close: closeCopyMenu,
  triggerAttrs: copyTriggerAttrs,
} = useContextMenu();

let unmounted = false;
let hostEpoch = 0;
let infoEpoch = 0;
let securityEpoch = 0;
let sizeEpoch = 0;

onBeforeUnmount(() => {
  unmounted = true;
  hostEpoch += 1;
});

const running = computed(() => {
  const status = serviceStatus.value.data.status?.status;
  return status === ServiceStatus_Type.STARTED || status === ServiceStatus_Type.STARTING;
});

function loadInfo() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  const requestId = ++infoEpoch;
  const epoch = hostEpoch;
  coreVersion.value = null;
  currentHost.core
    .info()
    .then((value) => {
      if (!unmounted && epoch === hostEpoch && requestId === infoEpoch && host.value === currentHost) {
        coreVersion.value = value.version;
      }
    })
    .catch((error: unknown) => {
      if (!unmounted && epoch === hostEpoch && requestId === infoEpoch && host.value === currentHost) {
        showError(error);
      }
    });
}

function refreshSecuritySettings() {
  const currentHost = host.value;
  if (currentHost === null) {
    return Promise.resolve();
  }
  const requestId = ++securityEpoch;
  const epoch = hostEpoch;
  return currentHost.core.securitySettings().then((value) => {
    if (
      !unmounted &&
      epoch === hostEpoch &&
      requestId === securityEpoch &&
      host.value === currentHost
    ) {
      securitySettings.value = value;
    }
  });
}

function refreshSize() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  const requestId = ++sizeEpoch;
  const epoch = hostEpoch;
  dataSize.value = null;
  currentHost.core
    .workingDirectory()
    .then((value) => {
      if (!unmounted && epoch === hostEpoch && requestId === sizeEpoch && host.value === currentHost) {
        dataSize.value = value.size;
      }
    })
    .catch(() => {
      if (!unmounted && epoch === hostEpoch && requestId === sizeEpoch && host.value === currentHost) {
        dataSize.value = "unavailable";
      }
    });
}

watch(
  host,
  (currentHost) => {
    hostEpoch += 1;
    infoEpoch += 1;
    securityEpoch += 1;
    sizeEpoch += 1;
    coreVersion.value = null;
    securitySettings.value = null;
    dataSize.value = null;
    savingInsecureMode.value = false;
    busy.value = false;
    confirming.value = false;
    if (currentHost === null) {
      return;
    }
    const epoch = hostEpoch;
    loadInfo();
    refreshSecuritySettings().catch((error: unknown) => {
      if (!unmounted && epoch === hostEpoch && host.value === currentHost) {
        showError(error);
      }
    });
    refreshSize();
  },
  { immediate: true },
);

function copyVersion() {
  void navigator.clipboard.writeText(coreVersion.value ?? "").catch(showError);
}

function toggleInsecureMode(enabled: boolean) {
  const currentHost = host.value;
  if (currentHost === null || securitySettings.value === null) {
    return;
  }
  const epoch = hostEpoch;
  securitySettings.value = { ...securitySettings.value, insecureModeEnabled: enabled };
  savingInsecureMode.value = true;
  currentHost.core
    .setInsecureModeEnabled(enabled)
    .then(() => {
      if (!unmounted && epoch === hostEpoch && host.value === currentHost) {
        return refreshSecuritySettings();
      }
      return undefined;
    })
    .catch((error: unknown) => {
      if (unmounted || epoch !== hostEpoch || host.value !== currentHost) {
        return undefined;
      }
      showError(error);
      return refreshSecuritySettings().catch((refreshError: unknown) => {
        if (!unmounted && epoch === hostEpoch && host.value === currentHost) {
          showError(refreshError);
        }
      });
    })
    .finally(() => {
      if (!unmounted && epoch === hostEpoch && host.value === currentHost) {
        savingInsecureMode.value = false;
      }
    });
}

function toggleDisableWarnings(value: boolean) {
  disableWarnings.value = value;
  saveDisableDeprecatedWarnings(value);
}

function destroy() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  const epoch = hostEpoch;
  busy.value = true;
  currentHost.core
    .destroyWorkingDirectory()
    .then(() => {
      if (!unmounted && epoch === hostEpoch && host.value === currentHost) {
        confirming.value = false;
        loadInfo();
        refreshSize();
      }
    })
    .catch((error: unknown) => {
      if (!unmounted && epoch === hostEpoch && host.value === currentHost) {
        showError(error);
      }
    })
    .finally(() => {
      if (!unmounted && epoch === hostEpoch && host.value === currentHost) {
        busy.value = false;
      }
    });
}

function onDestroyClick() {
  if (running.value) {
    confirming.value = true;
  } else {
    destroy();
  }
}

function closeConfirmDialog() {
  if (!busy.value) {
    confirming.value = false;
  }
}
</script>

<template>
  <div v-if="host !== null" class="page">
    <SettingsPageHeader :title="t('Core')" />
    <div class="settings-stack">
      <div v-if="coreVersion === null" :class="styles.dialogLoading">
        <AppSpinner />
      </div>

      <template v-else>
        <MiuixCard :class="styles.groupCard">
          <MiuixBasicComponent :title="t('Version')" v-bind="copyTriggerAttrs">
            <template #end>
              <span :class="styles.rowDetail">{{ coreVersion }}</span>
            </template>
          </MiuixBasicComponent>

          <MiuixBasicComponent :title="t('Data Size')">
            <template #end>
              <AppSpinner v-if="dataSize === null" :size="16" />
              <span v-else-if="dataSize === 'unavailable'" :class="styles.fieldError">
                {{ t("Unavailable") }}
              </span>
              <span v-else :class="styles.rowDetail">{{ formatBytes(dataSize) }}</span>
            </template>
          </MiuixBasicComponent>
        </MiuixCard>

        <div v-if="securitySettings?.available" class="miuix-section">
          <MiuixSmallTitle :text="t('Security')" />
          <MiuixCard :class="styles.groupCard">
            <MiuixSwitchPreference
              :title="t('Insecure Mode')"
              :summary="t('Allow configurations to use privileges unrelated to networking.')"
              :model-value="securitySettings.insecureModeEnabled"
              :disabled="savingInsecureMode"
              @update:model-value="toggleInsecureMode"
            />
          </MiuixCard>
        </div>

        <div v-if="coreVersion.includes('-')" class="miuix-section">
          <MiuixSmallTitle :text="t('Beta Settings')" />
          <MiuixCard :class="styles.groupCard">
            <MiuixSwitchPreference
              :title="t('Disable Deprecated Warnings')"
              :summary="t('Do not show warnings about usages of deprecated features.')"
              :model-value="disableWarnings"
              @update:model-value="toggleDisableWarnings"
            />
          </MiuixCard>
        </div>

        <div class="miuix-section">
          <MiuixSmallTitle :text="t('Working Directory')" />
          <MiuixCard :class="styles.groupCard">
            <MiuixBasicComponent
              :title="t('Destroy')"
              title-color="var(--danger)"
              :disabled="busy"
              clickable
              @click="onDestroyClick"
            >
              <template v-if="busy && !confirming" #end>
                <AppSpinner :size="16" />
              </template>
            </MiuixBasicComponent>
          </MiuixCard>
        </div>
      </template>
    </div>

    <ContextMenuPopover :point="copyPoint" @close="closeCopyMenu">
      <AppMenuItem icon="content_copy" @select="copyVersion">
        {{ t("Copy") }}
      </AppMenuItem>
    </ContextMenuPopover>

    <AppDialog
      :model-value="confirming"
      :title="t('Service is Running')"
      :close-on-click-modal="!busy"
      :close-on-escape="!busy"
      @update:model-value="!$event && closeConfirmDialog()"
    >
      <p class="dialog-message">
        {{ t("The service must be stopped before destroying the working directory.") }}
      </p>
      <div class="row-actions dialog-actions">
        <AppButton :disabled="busy" @click="closeConfirmDialog">
          {{ t("Cancel") }}
        </AppButton>
        <AppButton variant="danger" :disabled="busy" @click="destroy">
          <AppSpinner v-if="busy" :size="16" />
          <template v-else>{{ t("Stop Service and Continue") }}</template>
        </AppButton>
      </div>
    </AppDialog>
  </div>
</template>
