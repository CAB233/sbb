<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { showSnackbar } from "miuix-vue";

import { navigate } from "../../app/context";
import { useLocalDesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import PageHeader from "../../components/PageHeader.vue";
import { AppIcon, AppIconButton, AppSpinner, EmptyState } from "../../components/ui";
import crashStyles from "../CrashReportsView.module.css";
import {
  crashReportFileDisplayName,
  crashReportTitle,
  oomReportFileDisplayName,
  oomReportPath,
  oomReportTitle,
  powerReportFileDisplayName,
  powerReportPath,
  powerReportTitle,
} from "../reportFormat";
import MetadataCard from "./MetadataCard.vue";
import type { ReportKind } from "./ReportDetailBody.vue";

const props = defineProps<{
  kind: ReportKind;
  name: string;
  file: string;
  timestamp: number | null;
}>();

const host = useLocalDesktopHost();
const { t, language } = useI18n();
const content = ref<string | null>(null);

const LIST_PATHS: Record<ReportKind, string> = {
  crash: "tools/crash-reports",
  oom: "tools/oom-reports",
  power: "tools/power-reports",
};

const listPath = computed(() => LIST_PATHS[props.kind]);

const detailPath = computed(() => {
  if (props.kind === "crash") {
    const base = `tools/crash-reports/${encodeURIComponent(props.name)}`;
    return props.timestamp !== null ? `${base}?at=${props.timestamp}` : base;
  }
  if (props.kind === "oom") {
    return oomReportPath(props.name, props.timestamp);
  }
  return powerReportPath(props.name, props.timestamp);
});

const pageTitle = computed(() => {
  if (props.kind === "crash") {
    return crashReportFileDisplayName(props.file, t);
  }
  if (props.kind === "oom") {
    return oomReportFileDisplayName(props.file, t);
  }
  return powerReportFileDisplayName(props.file, t);
});

const backLabel = computed(() => {
  if (props.kind === "crash") {
    return crashReportTitle(props.name, props.timestamp, language.value);
  }
  if (props.kind === "oom") {
    return oomReportTitle(props.name, props.timestamp, language.value);
  }
  return powerReportTitle(props.name, props.timestamp, language.value);
});

watch(
  [host, () => props.kind, () => props.name, () => props.file],
  ([currentHost, kind, name, file], _prev, onCleanup) => {
    if (currentHost === null) {
      content.value = null;
      return;
    }
    let stale = false;
    onCleanup(() => {
      stale = true;
    });
    content.value = null;
    currentHost.reports[kind]
      .read(name)
      .then((files) => {
        if (!stale) {
          content.value = files.find((entry) => entry.name === file)?.content ?? "";
        }
      })
      .catch((error: unknown) => {
        showError(error);
        if (!stale) {
          content.value = "";
        }
      });
  },
  { immediate: true },
);

function copyContent() {
  const text = content.value;
  if (!text) {
    return;
  }
  void Promise.resolve()
    .then(() => navigator.clipboard.writeText(text))
    .then(() => {
      const preview = text.length > 36 ? `${text.slice(0, 36)}…` : text;
      void showSnackbar({
        message: `${t("Copy")}: ${preview}`,
        duration: "short",
      });
    })
    .catch(showError);
}

function downloadContent() {
  const text = content.value;
  if (!text) {
    return;
  }
  const type = props.file.endsWith(".json")
    ? "application/json;charset=utf-8"
    : "text/plain;charset=utf-8";
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${props.name}-${props.file}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function removeReport() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports[props.kind]
    .remove(props.name)
    .then(() => navigate(listPath.value))
    .catch(showError);
}
</script>

<template>
  <div v-if="host !== null" class="page">
    <PageHeader
      :title="pageTitle"
      :back="{ label: backLabel, onClick: () => navigate(detailPath) }"
    >
      <template v-if="content !== null" #actions>
        <AppIconButton
          v-if="content !== ''"
          :title="t('Copy')"
          :aria-label="t('Copy')"
          @click="copyContent"
        >
          <AppIcon name="content_copy" />
        </AppIconButton>
        <AppIconButton
          v-if="content !== ''"
          :title="t('Download')"
          :aria-label="t('Download')"
          @click="downloadContent"
        >
          <AppIcon name="download" />
        </AppIconButton>
        <AppIconButton
          danger
          :title="t('Delete')"
          :aria-label="t('Delete')"
          @click="removeReport"
        >
          <AppIcon name="delete" />
        </AppIconButton>
      </template>
    </PageHeader>

    <div class="settings-stack">
      <AppSpinner v-if="content === null" />
      <EmptyState v-else-if="content === ''">{{ t("Empty") }}</EmptyState>
      <MetadataCard v-else-if="file === 'metadata.json'" :content="content" />
      <pre v-else :class="crashStyles.fileContent">{{ content }}</pre>
    </div>
  </div>
</template>
