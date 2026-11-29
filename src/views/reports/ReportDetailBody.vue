<script setup lang="ts">
import { computed, ref, watch } from "vue";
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

interface NormalizedReportFile {
  name: string;
  displayName: string;
  isStatic: boolean;
  path: string;
}

const props = defineProps<{
  kind: ReportKind;
  name: string;
  timestamp: number | null;
}>();

const host = useLocalDesktopHost();
const { t, language } = useI18n();
const files = ref<NormalizedReportFile[] | null>(null);
const sharing = ref(false);

function crashReportPath(name: string, crashedAt: number | null, file?: string): string {
  const base = `tools/crash-reports/${encodeURIComponent(name)}${file === undefined ? "" : `/${encodeURIComponent(file)}`}`;
  return crashedAt !== null ? `${base}?at=${crashedAt}` : base;
}

const LIST_PATHS: Record<ReportKind, string> = {
  crash: "tools/crash-reports",
  oom: "tools/oom-reports",
  power: "tools/power-reports",
};

const listPath = computed(() => LIST_PATHS[props.kind]);

const backLabel = computed(() => {
  if (props.kind === "crash") {
    return t("Crash Report");
  }
  if (props.kind === "oom") {
    return t("OOM Report");
  }
  return t("Power Report");
});

const pageTitle = computed(() => {
  if (props.kind === "crash") {
    return crashReportTitle(props.name, props.timestamp, language.value);
  }
  if (props.kind === "oom") {
    return oomReportTitle(props.name, props.timestamp, language.value);
  }
  return powerReportTitle(props.name, props.timestamp, language.value);
});

const hasConfiguration = computed(
  () => files.value?.some((file) => file.name === "configuration.json") ?? false,
);
const hasLog = computed(
  () =>
    props.kind !== "crash" && (files.value?.some((file) => file.name === "go.log") ?? false),
);

watch(
  [host, () => props.kind, () => props.name],
  ([currentHost, kind, name], _prev, onCleanup) => {
    sharing.value = false;
    if (currentHost === null) {
      files.value = null;
      return;
    }
    let stale = false;
    onCleanup(() => {
      stale = true;
    });
    files.value = null;
    const store = currentHost.reports[kind];
    store
      .read(name)
      .then((entries) => {
        if (stale) {
          return;
        }
        files.value = entries.map((entry) => {
          const isStatic =
            "isBinary" in entry ? entry.isBinary : entry.isProfile;
          const displayName =
            kind === "crash"
              ? crashReportFileDisplayName(entry.name, t)
              : kind === "oom"
                ? isStatic
                  ? entry.name
                  : oomReportFileDisplayName(entry.name, t)
                : isStatic
                  ? entry.name
                  : powerReportFileDisplayName(entry.name, t);
          const path =
            kind === "crash"
              ? crashReportPath(name, props.timestamp, entry.name)
              : kind === "oom"
                ? oomReportFilePath(name, entry.name, props.timestamp)
                : powerReportFilePath(name, entry.name, props.timestamp);
          return {
            name: entry.name,
            displayName,
            isStatic,
            path,
          };
        });
        store.markRead(name).catch(showError);
      })
      .catch((error: unknown) => {
        showError(error);
        if (!stale) {
          files.value = [];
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
  currentHost.reports[props.kind]
    .remove(props.name)
    .then(() => navigate(listPath.value))
    .catch(showError);
}

function handleSave(options: DesktopCrashReportExportOptions) {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports[props.kind].exportFile(props.name, options).catch(showError);
}

function handleShare(options: DesktopCrashReportExportOptions) {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  currentHost.reports[props.kind]
    .createArchive(props.name, options)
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
