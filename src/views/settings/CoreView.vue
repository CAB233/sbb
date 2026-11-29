<script setup lang="ts">
import { computed, ref, watch } from "vue";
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

const coreVersion = ref<string | null>(null);
const securitySettings = ref<{ available: boolean; insecureModeEnabled: boolean } | null>(null);
const savingInsecureMode = ref(false);
const dataSize = ref<number | "unavailable" | null>(null);
const disableWarnings = ref(loadDisableDeprecatedWarnings());
const confirming = ref(false);
const busy = ref(false);

const copyMenu = useContextMenu();

const running = computed(() => {
  const status = serviceStatus.value.data.status?.status;
  return status === ServiceStatus_Type.STARTED || status === ServiceStatus_Type.STARTING;
});

function loadInfo() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  coreVersion.value = null;
  currentHost.core
    .info()
    .then((value) => {
      if (host.value === currentHost) {
        coreVersion.value = value.version;
      }
    })
    .catch(showError);
}

function refreshSecuritySettings() {
  const currentHost = host.value;
  if (currentHost === null) {
    return Promise.resolve();
  }
  return currentHost.core.securitySettings().then((value) => {
    if (host.value === currentHost) {
      securitySettings.value = value;
    }
  });
}

function refreshSize() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  dataSize.value = null;
  currentHost.core
    .workingDirectory()
    .then((value) => {
      if (host.value === currentHost) {
        dataSize.value = value.size;
      }
    })
    .catch(() => {
      if (host.value === currentHost) {
        dataSize.value = "unavailable";
      }
    });
}

watch(
  host,
  (currentHost) => {
    coreVersion.value = null;
    securitySettings.value = null;
    dataSize.value = null;
    if (currentHost === null) {
      return;
    }
    loadInfo();
    refreshSecuritySettings().catch(showError);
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
  securitySettings.value = { ...securitySettings.value, insecureModeEnabled: enabled };
  savingInsecureMode.value = true;
  currentHost.core
    .setInsecureModeEnabled(enabled)
    .then(refreshSecuritySettings)
    .catch((error) => {
      showError(error);
      return refreshSecuritySettings().catch(showError);
    })
    .finally(() => {
      savingInsecureMode.value = false;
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
  busy.value = true;
  currentHost.core
    .destroyWorkingDirectory()
    .then(() => {
      confirming.value = false;
      loadInfo();
      refreshSize();
    })
    .catch(showError)
    .finally(() => {
      busy.value = false;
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
          <MiuixBasicComponent :title="t('Version')" v-bind="copyMenu.triggerAttrs">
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

    <ContextMenuPopover v-model:point="copyMenu.point.value">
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
