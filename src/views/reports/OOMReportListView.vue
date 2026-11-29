<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import {
  MiuixCard,
  MiuixDivider,
  MiuixDropdownPreference,
  MiuixSmallTitle,
  MiuixSwitchPreference,
} from "miuix-vue";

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
import { oomReportPath } from "../reportFormat";
import ReportListCard, { type ReportListItem } from "./ReportListCard.vue";

const MEMORY_LIMIT_OPTIONS_MB = [50, 100, 200, 300, 500, 750, 1024];
const MEMORY_LIMIT_ITEMS = MEMORY_LIMIT_OPTIONS_MB.map((value) => `${value} MB`);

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
let triggerTimer: ReturnType<typeof setTimeout> | null = null;
let disposed = false;

onBeforeUnmount(() => {
  disposed = true;
  if (triggerTimer !== null) {
    clearTimeout(triggerTimer);
    triggerTimer = null;
  }
});

function reload() {
  const currentHost = host.value;
  if (currentHost === null) {
    reports.value = null;
    return;
  }
  const token = ++loadToken;
  currentHost.reports.oom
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
    path: oomReportPath(report.name, report.recordedAt),
  })),
);

const memoryLimitIndex = computed(() => {
  const current = settings.value?.oomMemoryLimitMB ?? 0;
  const idx = MEMORY_LIMIT_OPTIONS_MB.indexOf(current);
  return idx >= 0 ? idx : 0;
});

function deleteAll() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports.oom.removeAll().then(reload).catch(showError);
}

function fetchReport() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  if (!started.value) {
    showError(new Error(t("Service not started")));
    return;
  }
  currentHost.reports
    .triggerOOMReport()
    .then(() => {
      if (disposed) {
        return;
      }
      if (triggerTimer !== null) {
        clearTimeout(triggerTimer);
      }
      triggerTimer = setTimeout(() => {
        triggerTimer = null;
        reload();
      }, 1000);
    })
    .catch(showError);
}

function applySettings(update: Partial<DesktopSettingsState>, save: () => Promise<void>) {
  const currentHost = host.value;
  if (currentHost === null || settings.value === null) {
    return;
  }
  settings.value = { ...settings.value, ...update };
  save()
    .then(() => (started.value ? currentHost.service.start() : undefined))
    .catch(showError);
}

function toggleOomKiller(value: boolean) {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  applySettings({ oomKillerEnabled: value }, () =>
    currentHost.settings.setOOMKillerEnabled(value),
  );
}

function selectMemoryLimit(index: number) {
  const currentHost = host.value;
  const value = MEMORY_LIMIT_OPTIONS_MB[index];
  if (currentHost === null || value === undefined) {
    return;
  }
  applySettings({ oomMemoryLimitMB: value }, () =>
    currentHost.settings.setOOMMemoryLimitMB(value),
  );
}

function toggleKillConnections(value: boolean) {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  applySettings({ oomKillerKillConnections: value }, () =>
    currentHost.settings.setOOMKillerKillConnections(value),
  );
}
</script>

<template>
  <div v-if="host !== null" class="page">
    <ToolsPageHeader :title="t('OOM Report')">
      <template #actions>
        <AppMenu>
          <AppMenuItem icon="memory" @select="fetchReport">
            {{ t("Fetch Memory Report") }}
          </AppMenuItem>
          <AppMenuItem
            v-if="reports !== null && reports.length > 0"
            danger
            icon="delete"
            @select="deleteAll"
          >
            {{ t("Delete All") }}
          </AppMenuItem>
        </AppMenu>
      </template>
    </ToolsPageHeader>

    <div class="settings-stack">
      <AppSpinner v-if="reports === null || settings === null" />
      <template v-else>
        <ReportListCard
          :items="reportItems"
          :footer-hint="
            t(
              'When memory limit is enabled, you will receive a report if the service memory exceeds the limit. You can also manually trigger report collection.',
            )
          "
        />

        <section class="miuix-section">
          <MiuixSmallTitle :text="t('Settings')" />
          <MiuixCard :class="oomStyles.reportSettingsCard">
            <MiuixSwitchPreference
              :title="t('Enable Memory Limit')"
              :summary="
                t(
                  'Provide a soft memory limit for the service. The service will perform multiple processes to try to stay within this memory limit.',
                )
              "
              :model-value="settings.oomKillerEnabled"
              @update:model-value="toggleOomKiller"
            />
            <template v-if="settings.oomKillerEnabled">
              <MiuixDivider />
              <MiuixDropdownPreference
                :title="t('Memory Limit')"
                :items="MEMORY_LIMIT_ITEMS"
                :model-value="memoryLimitIndex"
                @update:model-value="selectMemoryLimit"
              />
              <MiuixDivider />
              <MiuixSwitchPreference
                :title="t('Kill Connections')"
                :summary="
                  t(
                    'Kill all connections to free memory when the service memory exceeds the limit.',
                  )
                "
                :model-value="settings.oomKillerKillConnections"
                @update:model-value="toggleKillConnections"
              />
            </template>
          </MiuixCard>
        </section>
      </template>
    </div>
  </div>
</template>
