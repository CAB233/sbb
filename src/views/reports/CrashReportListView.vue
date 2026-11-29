<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";

import { useLocalDesktopHost, type DesktopCrashReport } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import ToolsPageHeader from "../../components/ToolsPageHeader.vue";
import { AppMenu, AppMenuItem, AppMenuLabel, AppSpinner } from "../../components/ui";
import ReportListCard, { type ReportListItem } from "./ReportListCard.vue";

const host = useLocalDesktopHost();
const { t } = useI18n();
const reports = shallowRef<DesktopCrashReport[] | null>(null);
const isDev = import.meta.env.DEV;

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
  currentHost.reports.crash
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
  () => {
    reports.value = null;
    reload();
  },
  { immediate: true },
);

const reportItems = computed<ReportListItem[]>(() =>
  (reports.value ?? []).map((report) => ({
    name: report.name,
    timestamp: report.crashedAt,
    isRead: report.isRead,
    path: `tools/crash-reports/${encodeURIComponent(report.name)}?at=${report.crashedAt}`,
  })),
);

function deleteAll() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports.crash.removeAll().then(reload).catch(showError);
}

function triggerAppCrash(type: "js" | "native") {
  host.value?.reports.triggerAppCrash(type).catch(showError);
}

function triggerDaemonCrash(type: "go" | "native") {
  host.value?.reports.triggerDebugCrash(type).catch(showError);
}
</script>

<template>
  <div v-if="host !== null" class="page">
    <ToolsPageHeader :title="t('Crash Report')">
      <template v-if="isDev || (reports !== null && reports.length > 0)" #actions>
        <AppMenu v-if="isDev" icon="bug_report" title="Crash Trigger">
          <AppMenuLabel>Application</AppMenuLabel>
          <AppMenuItem @select="triggerAppCrash('js')">JS Crash</AppMenuItem>
          <AppMenuItem @select="triggerAppCrash('native')">Native Crash</AppMenuItem>
          <AppMenuLabel>Daemon</AppMenuLabel>
          <AppMenuItem @select="triggerDaemonCrash('go')">Go Crash</AppMenuItem>
          <AppMenuItem @select="triggerDaemonCrash('native')">Native Crash</AppMenuItem>
        </AppMenu>
        <AppMenu v-if="reports !== null && reports.length > 0">
          <AppMenuItem danger icon="delete" @select="deleteAll">
            {{ t("Delete All") }}
          </AppMenuItem>
        </AppMenu>
      </template>
    </ToolsPageHeader>

    <div class="settings-stack">
      <AppSpinner v-if="reports === null" />
      <ReportListCard
        v-else
        :items="reportItems"
        :footer-hint="t('You will receive a report when a crash occurs.')"
      />
    </div>
  </div>
</template>
