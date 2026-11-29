<script setup lang="ts">
import { computed, ref, shallowRef, watch, watchEffect } from "vue";
import { MiuixInput, MiuixSwitch } from "miuix-vue";

import type { OutboundsData } from "../../api/daemon";
import { formatBitrate, proxyDisplayType } from "../../api/format";
import { useStream, type StreamSnapshot } from "../../api/stream";
import { useApi, useIsMobile } from "../../app/context";
import { useLocalDesktopHost } from "../../app/desktop";
import { useStreamingAction } from "../../app/hooks";
import { useI18n } from "../../app/i18n";
import ToolsPageHeader from "../../components/ToolsPageHeader.vue";
import {
  AppBottomSheet,
  AppButton,
  AppCard,
  AppDialog,
  AppField,
  AppIcon,
  AppSelect,
  AppSpinner,
  Badge,
  DataLine,
  SearchInput,
  type BadgeTone,
  type SelectOption,
} from "../../components/ui";
import {
  ServiceStatus_Type,
  type NetworkQualityTestProgress,
} from "../../gen/daemon/started_service_pb";
import styles from "../TailscaleView.module.css";

const NETWORK_QUALITY_DEFAULT_URL = "https://mensura.cdn-apple.com/api/v1/gm/config";

const api = useApi();
const { t } = useI18n();
const host = useLocalDesktopHost();
const isMobile = useIsMobile();
const serviceStatus = useStream(() => api.value.serviceStatus);
const started = computed(
  () => serviceStatus.value.data.status?.status === ServiceStatus_Type.STARTED,
);
const standalone = computed(() => host.value !== null && !started.value);

const configURL = ref(NETWORK_QUALITY_DEFAULT_URL);
const outboundTag = ref("");
const serial = ref(false);
const http3 = ref(false);
const maxRuntime = ref(20);
const progress = shallowRef<NetworkQualityTestProgress | null>(null);
const { running, error, reportError, start: startAction, stop } = useStreamingAction();

watch(
  standalone,
  (isStandalone) => {
    if (isStandalone) {
      outboundTag.value = "";
    }
  },
  { immediate: true },
);

const outbounds = shallowRef<StreamSnapshot<OutboundsData>>({
  phase: "connecting",
  data: { outbounds: [], loaded: false },
});

watchEffect((onCleanup) => {
  if (standalone.value) {
    outbounds.value = { phase: "connecting", data: { outbounds: [], loaded: false } };
    return;
  }
  const store = api.value.outbounds;
  outbounds.value = store.getSnapshot();
  const unsubscribe = store.subscribe(() => {
    outbounds.value = store.getSnapshot();
  });
  onCleanup(unsubscribe);
});

const pickerOpen = ref(false);
const pickerSearch = ref("");

const filteredOutbounds = computed(() => {
  const query = pickerSearch.value.trim().toLowerCase();
  return outbounds.value.data.outbounds.filter(
    (outbound) =>
      query === "" ||
      outbound.tag.toLowerCase().includes(query) ||
      proxyDisplayType(outbound.type).toLowerCase().includes(query),
  );
});

function openPicker() {
  pickerSearch.value = "";
  pickerOpen.value = true;
}

function selectOutbound(value: string) {
  pickerOpen.value = false;
  outboundTag.value = value;
}

const maxRuntimeOptions = computed<SelectOption<number>[]>(() =>
  [20, 30, 60].map((count) => ({
    value: count,
    label: t("{count} seconds", { count }),
  })),
);

function start() {
  startAction(async (signal) => {
    progress.value = null;
    const updates =
      host.value !== null && !started.value
        ? host.value.tools.startStandaloneNetworkQualityTest(
            {
              configURL: configURL.value,
              serial: serial.value,
              http3: http3.value,
              maxRuntimeSeconds: maxRuntime.value,
            },
            { signal },
          )
        : api.value.client.startNetworkQualityTest(
            {
              configURL: configURL.value,
              outboundTag: outboundTag.value,
              serial: serial.value,
              http3: http3.value,
              maxRuntimeSeconds: maxRuntime.value,
            },
            { signal },
          );
    for await (const update of updates) {
      progress.value = update;
      if (update.error !== "") {
        reportError(update.error);
      }
    }
  });
}

const finished = computed(() => progress.value?.isFinal ?? false);
const phase = computed(() => progress.value?.phase ?? 0);

function accuracyTone(accuracy: number): BadgeTone {
  switch (accuracy) {
    case 2:
      return "good";
    case 1:
      return "medium";
    default:
      return "bad";
  }
}

function accuracyLabel(accuracy: number): string {
  switch (accuracy) {
    case 2:
      return t("High");
    case 1:
      return t("Medium");
    default:
      return t("Low");
  }
}
</script>

<template>
  <div class="page">
    <ToolsPageHeader :title="t('Network Quality')" />
    <div class="settings-stack">
      <AppCard>
        <AppField :label="t('Configuration URL')">
          <MiuixInput v-model="configURL" :disabled="running" />
        </AppField>
        <AppField v-if="!standalone" :label="t('Outbound')">
          <button
            type="button"
            class="select"
            aria-haspopup="dialog"
            :aria-expanded="pickerOpen"
            :disabled="running"
            @click="openPicker"
          >
            <span class="select-value">
              {{ outboundTag === "" ? t("Default") : outboundTag }}
            </span>
          </button>
        </AppField>
        <AppField :label="t('Max runtime')">
          <AppSelect v-model="maxRuntime" :options="maxRuntimeOptions" :disabled="running" />
        </AppField>
        <div class="toggle-line">
          <span>{{ t("Serial") }}</span>
          <MiuixSwitch v-model="serial" :disabled="running" />
        </div>
        <div class="toggle-line">
          <span>HTTP/3</span>
          <MiuixSwitch v-model="http3" :disabled="running" />
        </div>
        <div class="row-actions" :class="styles.actionRow">
          <AppButton v-if="running" variant="danger" @click="stop">
            <AppIcon name="stop" :size="13" />
            {{ t("Cancel test") }}
          </AppButton>
          <AppButton v-else variant="primary" @click="start">
            <AppIcon name="play_arrow" :size="13" />
            {{ t("Start test") }}
          </AppButton>
        </div>
      </AppCard>

      <AppCard v-if="running || progress !== null || error !== ''" :title="t('Results')">
        <div v-if="error !== ''" class="banner error" :class="styles.resultBanner">
          <AppIcon name="warning_amber" />
          <div>{{ error }}</div>
        </div>

        <template v-if="progress">
          <DataLine
            :label="t('Idle latency')"
            :value="progress.idleLatencyMs > 0 ? `${progress.idleLatencyMs} ms` : '-'"
          />
          <DataLine :label="t('Download')">
            <span :class="styles.resultValue">
              <AppSpinner v-if="running && !finished && phase === 1" />
              {{
                progress.downloadCapacity > 0n
                  ? formatBitrate(progress.downloadCapacity)
                  : "-"
              }}
              <Badge
                v-if="finished && progress.downloadCapacity > 0n"
                :tone="accuracyTone(progress.downloadCapacityAccuracy)"
              >
                {{ accuracyLabel(progress.downloadCapacityAccuracy) }}
              </Badge>
            </span>
          </DataLine>
          <DataLine :label="t('Upload')">
            <span :class="styles.resultValue">
              <AppSpinner v-if="running && !finished && phase === 2" />
              {{
                progress.uploadCapacity > 0n ? formatBitrate(progress.uploadCapacity) : "-"
              }}
              <Badge
                v-if="finished && progress.uploadCapacity > 0n"
                :tone="accuracyTone(progress.uploadCapacityAccuracy)"
              >
                {{ accuracyLabel(progress.uploadCapacityAccuracy) }}
              </Badge>
            </span>
          </DataLine>
          <DataLine :label="t('Download RPM')">
            <span :class="styles.resultValue">
              <AppSpinner v-if="running && !finished && phase === 1" />
              {{ progress.downloadRPM > 0 ? String(progress.downloadRPM) : "-" }}
              <Badge
                v-if="finished && progress.downloadRPM > 0"
                :tone="accuracyTone(progress.downloadRPMAccuracy)"
              >
                {{ accuracyLabel(progress.downloadRPMAccuracy) }}
              </Badge>
            </span>
          </DataLine>
          <DataLine :label="t('Upload RPM')">
            <span :class="styles.resultValue">
              <AppSpinner v-if="running && !finished && phase === 2" />
              {{ progress.uploadRPM > 0 ? String(progress.uploadRPM) : "-" }}
              <Badge
                v-if="finished && progress.uploadRPM > 0"
                :tone="accuracyTone(progress.uploadRPMAccuracy)"
              >
                {{ accuracyLabel(progress.uploadRPMAccuracy) }}
              </Badge>
            </span>
          </DataLine>
          <DataLine
            :label="t('Elapsed')"
            :value="`${(Number(progress.elapsedMs) / 1000).toFixed(1)}s`"
          />
        </template>

        <div v-if="!progress && running" class="hint" :class="styles.loadingHint">
          <AppSpinner /> {{ t("Fetching configuration...") }}
        </div>
      </AppCard>
    </div>

    <AppBottomSheet v-if="isMobile" v-model="pickerOpen" :title="t('Outbound')">
      <div :class="styles.pickerSearch">
        <SearchInput v-model="pickerSearch" />
      </div>
      <div :class="styles.pickerList">
        <button type="button" class="peer-row" @click="selectOutbound('')">
          <span class="peer-name">{{ t("Default") }}</span>
          <span v-if="outboundTag === ''" class="badges">
            <AppIcon name="check" :size="14" />
          </span>
        </button>
        <button
          v-for="outbound in filteredOutbounds"
          :key="outbound.tag"
          type="button"
          class="peer-row"
          @click="selectOutbound(outbound.tag)"
        >
          <span class="peer-name">{{ outbound.tag }}</span>
          <span class="peer-address">
            {{ proxyDisplayType(outbound.type)
            }}{{ outbound.urlTestDelay > 0 ? ` · ${outbound.urlTestDelay}ms` : "" }}
          </span>
          <span v-if="outboundTag === outbound.tag" class="badges">
            <AppIcon name="check" :size="14" />
          </span>
        </button>
      </div>
    </AppBottomSheet>

    <AppDialog v-else v-model="pickerOpen" :title="t('Outbound')">
      <div :class="styles.pickerSearch">
        <SearchInput v-model="pickerSearch" />
      </div>
      <div :class="styles.pickerList">
        <button type="button" class="peer-row" @click="selectOutbound('')">
          <span class="peer-name">{{ t("Default") }}</span>
          <span v-if="outboundTag === ''" class="badges">
            <AppIcon name="check" :size="14" />
          </span>
        </button>
        <button
          v-for="outbound in filteredOutbounds"
          :key="outbound.tag"
          type="button"
          class="peer-row"
          @click="selectOutbound(outbound.tag)"
        >
          <span class="peer-name">{{ outbound.tag }}</span>
          <span class="peer-address">
            {{ proxyDisplayType(outbound.type)
            }}{{ outbound.urlTestDelay > 0 ? ` · ${outbound.urlTestDelay}ms` : "" }}
          </span>
          <span v-if="outboundTag === outbound.tag" class="badges">
            <AppIcon name="check" :size="14" />
          </span>
        </button>
      </div>
    </AppDialog>
  </div>
</template>
