<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import {
  MiuixArrowPreference,
  MiuixBasicComponent,
  MiuixCard,
  MiuixDivider,
  MiuixSmallTitle,
} from "miuix-vue";

import { navigate } from "../../app/context";
import {
  useLocalDesktopHost,
  type DesktopCrashReportExportOptions,
} from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import PageHeader from "../../components/PageHeader.vue";
import { AppIcon, AppIconButton, AppSpinner, EmptyState } from "../../components/ui";
import { shareError, shareFile } from "../../lib/sharing";
import {
  crashReportFileDisplayName,
  crashReportTitle,
  oomReportFileDisplayName,
  oomReportFilePath,
  oomReportTitle,
  powerReportFileDisplayName,
  powerReportFilePath,
  powerReportTitle,
} from "../reportFormat";
import ReportShareDialog from "./ReportShareDialog.vue";

export type ReportKind = "crash" | "oom" | "power";

interface RawReportFile {
  name: string;
  isStatic: boolean;
}

interface NormalizedReportFile extends RawReportFile {
  displayName: string;
  path: string;
}

const { kind, name, timestamp } = defineProps<{
  kind: ReportKind;
  name: string;
  timestamp: number | null;
}>();

const host = useLocalDesktopHost();
const { t, language } = useI18n();
const rawFiles = shallowRef<RawReportFile[] | null>(null);
const sharing = shallowRef(false);
let disposed = false;

onBeforeUnmount(() => {
  disposed = true;
});

function crashReportPath(reportName: string, crashedAt: number | null, file?: string): string {
  const base = `tools/crash-reports/${encodeURIComponent(reportName)}${file === undefined ? "" : `/${encodeURIComponent(file)}`}`;
  return crashedAt !== null ? `${base}?at=${crashedAt}` : base;
}

const LIST_PATHS: Record<ReportKind, string> = {
  crash: "tools/crash-reports",
  oom: "tools/oom-reports",
  power: "tools/power-reports",
};

const listPath = computed(() => LIST_PATHS[kind]);

const backLabel = computed(() => {
  if (kind === "crash") {
    return t("Crash Report");
  }
  if (kind === "oom") {
    return t("OOM Report");
  }
  return t("Power Report");
});

const pageTitle = computed(() => {
  if (kind === "crash") {
    return crashReportTitle(name, timestamp, language.value);
  }
  if (kind === "oom") {
    return oomReportTitle(name, timestamp, language.value);
  }
  return powerReportTitle(name, timestamp, language.value);
});

const files = computed<NormalizedReportFile[] | null>(() => {
  const entries = rawFiles.value;
  if (entries === null) {
    return null;
  }
  return entries.map((entry) => {
    const displayName =
      kind === "crash"
        ? crashReportFileDisplayName(entry.name, t)
        : kind === "oom"
          ? entry.isStatic
            ? entry.name
            : oomReportFileDisplayName(entry.name, t)
          : entry.isStatic
            ? entry.name
            : powerReportFileDisplayName(entry.name, t);
    const path =
      kind === "crash"
        ? crashReportPath(name, timestamp, entry.name)
        : kind === "oom"
          ? oomReportFilePath(name, entry.name, timestamp)
          : powerReportFilePath(name, entry.name, timestamp);
    return {
      ...entry,
      displayName,
      path,
    };
  });
});

const hasConfiguration = computed(
  () => rawFiles.value?.some((file) => file.name === "configuration.json") ?? false,
);
const hasLog = computed(
  () => kind !== "crash" && (rawFiles.value?.some((file) => file.name === "go.log") ?? false),
);

watch(
  [host, () => kind, () => name],
  ([currentHost, currentKind, currentName], _prev, onCleanup) => {
    sharing.value = false;
    if (currentHost === null) {
      rawFiles.value = null;
      return;
    }
    let stale = false;
    onCleanup(() => {
      stale = true;
    });
    rawFiles.value = null;
    const store = currentHost.reports[currentKind];
    store
      .read(currentName)
      .then((entries) => {
        if (stale || disposed) {
          return;
        }
        rawFiles.value = entries.map((entry) => ({
          name: entry.name,
          isStatic: "isBinary" in entry ? entry.isBinary : entry.isProfile,
        }));
        store.markRead(currentName).catch(showError);
      })
      .catch((error: unknown) => {
        showError(error);
        if (!stale && !disposed) {
          rawFiles.value = [];
        }
      });
  },
  { immediate: true },
);

function removeReport() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports[kind]
    .remove(name)
    .then(() => {
      if (!disposed) {
        navigate(listPath.value);
      }
    })
    .catch(showError);
}

function handleSave(options: DesktopCrashReportExportOptions) {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports[kind].exportFile(name, options).catch(showError);
}

function handleShare(options: DesktopCrashReportExportOptions) {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports[kind]
    .createArchive(name, options)
    .then((archive) =>
      shareFile(currentHost, archive.fileName, archive.data, archive.mediaType),
    )
    .catch((error: unknown) => {
      const reportableError = shareError(error);
      if (reportableError !== null) {
        showError(reportableError);
      }
    });
}
</script>

<template>
  <div v-if="host !== null" class="page">
    <PageHeader
      :title="pageTitle"
      :back="{ label: backLabel, onClick: () => navigate(listPath) }"
    >
      <template v-if="files !== null && files.length > 0" #actions>
        <AppIconButton :title="t('Share')" :aria-label="t('Share')" @click="sharing = true">
          <AppIcon name="share" />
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
      <AppSpinner v-if="files === null" />
      <EmptyState v-else-if="files.length === 0">{{ t("Empty") }}</EmptyState>
      <section v-else class="miuix-section">
        <MiuixSmallTitle :text="t('Files')" />
        <MiuixCard>
          <template v-for="(file, index) in files" :key="file.name">
            <MiuixDivider v-if="index > 0" />
            <MiuixBasicComponent
              v-if="file.isStatic"
              :title="file.displayName"
              :clickable="false"
            />
            <MiuixArrowPreference
              v-else
              :title="file.displayName"
              @click="navigate(file.path)"
            />
          </template>
        </MiuixCard>
      </section>
    </div>

    <ReportShareDialog
      v-model="sharing"
      :host="host"
      :has-configuration="hasConfiguration"
      :has-log="hasLog"
      @save="handleSave"
      @share="handleShare"
    />
  </div>
</template>
