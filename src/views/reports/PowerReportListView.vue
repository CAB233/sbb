<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import { MiuixCard, MiuixSmallTitle, MiuixSwitchPreference } from "miuix-vue";

import { useStream } from "../../api/stream";
import { useApi } from "../../app/context";
import {
  useLocalDesktopHost,
  type DesktopOOMReport,
  type DesktopSettingsState,
} from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import ToolsPageHeader from "../../components/ToolsPageHeader.vue";
import { AppMenu, AppMenuItem, AppSpinner } from "../../components/ui";
import { ServiceStatus_Type } from "../../gen/daemon/started_service_pb";
import oomStyles from "../OOMReportsView.module.css";
import { powerReportPath } from "../reportFormat";
import ReportListCard, { type ReportListItem } from "./ReportListCard.vue";

const host = useLocalDesktopHost();
const api = useApi();
const { t } = useI18n();
const serviceStatus = useStream(() => api.value.serviceStatus);
const started = computed(
  () => serviceStatus.value.data.status?.status === ServiceStatus_Type.STARTED,
);

const reports = shallowRef<DesktopOOMReport[] | null>(null);
const settings = shallowRef<DesktopSettingsState | null>(null);

let loadToken = 0;
let disposed = false;

onBeforeUnmount(() => {
  disposed = true;
});

function reload() {
  const currentHost = host.value;
  if (currentHost === null) {
    reports.value = null;
    return;
  }
  const token = ++loadToken;
  currentHost.reports.power
    .list()
    .then((list) => {
      if (!disposed && token === loadToken && host.value === currentHost) {
        reports.value = list;
      }
    })
    .catch((error: unknown) => {
      showError(error);
      if (!disposed && token === loadToken && host.value === currentHost) {
        reports.value = [];
      }
    });
}

watch(
  host,
  (currentHost, _prev, onCleanup) => {
    reports.value = null;
    settings.value = null;
    if (currentHost === null) {
      return;
    }
    let stale = false;
    onCleanup(() => {
      stale = true;
    });
    reload();
    currentHost.settings
      .get()
      .then((value) => {
        if (!stale && !disposed) {
          settings.value = value;
        }
      })
      .catch(showError);
  },
  { immediate: true },
);

const reportItems = computed<ReportListItem[]>(() =>
  (reports.value ?? []).map((report) => ({
    name: report.name,
    timestamp: report.recordedAt,
    isRead: report.isRead,
    path: powerReportPath(report.name, report.recordedAt),
  })),
);

function deleteAll() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports.power.removeAll().then(reload).catch(showError);
}

function togglePowerReport(value: boolean) {
  const currentHost = host.value;
  if (currentHost === null || settings.value === null) {
    return;
  }
  settings.value = { ...settings.value, powerReportEnabled: value };
  currentHost.settings
    .setPowerReportEnabled(value)
    .then(() => (started.value ? currentHost.service.start() : undefined))
    .catch(showError);
}
</script>

<template>
  <div v-if="host !== null" class="page">
    <ToolsPageHeader :title="t('Power Report')">
      <template v-if="reports !== null && reports.length > 0" #actions>
        <AppMenu>
          <AppMenuItem danger icon="delete" @select="deleteAll">
            {{ t("Delete All") }}
          </AppMenuItem>
        </AppMenu>
      </template>
    </ToolsPageHeader>

    <div class="settings-stack">
      <AppSpinner v-if="reports === null || settings === null" />
      <template v-else>
        <section class="miuix-section">
          <MiuixSmallTitle :text="t('Settings')" />
          <MiuixCard :class="oomStyles.reportSettingsCard">
            <MiuixSwitchPreference
              :title="t('Enable Power Report')"
              :summary="t('A report is saved for each service run')"
              :model-value="settings.powerReportEnabled"
              @update:model-value="togglePowerReport"
            />
          </MiuixCard>
        </section>

        <ReportListCard :items="reportItems" />
      </template>
    </div>
  </div>
</template>
