<script setup lang="ts">
import { computed, ref, shallowRef, watch, watchEffect } from "vue";
import { MiuixInput } from "miuix-vue";

import type { OutboundsData } from "../../api/daemon";
import {
  natFilteringDescription,
  natFilteringTone,
  natMappingDescription,
  natMappingTone,
  proxyDisplayType,
} from "../../api/format";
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
  AppSpinner,
  Badge,
  DataLine,
  SearchInput,
} from "../../components/ui";
import {
  ServiceStatus_Type,
  type STUNTestProgress,
} from "../../gen/daemon/started_service_pb";
import styles from "../TailscaleView.module.css";

const STUN_DEFAULT_SERVER = "stun.voipgate.com:3478";

const api = useApi();
const { t } = useI18n();
const host = useLocalDesktopHost();
const isMobile = useIsMobile();
const serviceStatus = useStream(() => api.value.serviceStatus);
const started = computed(
  () => serviceStatus.value.data.status?.status === ServiceStatus_Type.STARTED,
);
const standalone = computed(() => host.value !== null && !started.value);

const server = ref(STUN_DEFAULT_SERVER);
const outboundTag = ref("");
const progress = shallowRef<STUNTestProgress | null>(null);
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

function start() {
  startAction(async (signal) => {
    progress.value = null;
    const updates =
      host.value !== null && !started.value
        ? host.value.tools.startStandaloneSTUNTest({ server: server.value }, { signal })
        : api.value.client.startSTUNTest(
            { server: server.value, outboundTag: outboundTag.value },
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
</script>

<template>
  <div class="page">
    <ToolsPageHeader :title="t('STUN Test')" />
    <div class="settings-stack">
      <AppCard>
        <AppField :label="t('Server')">
          <MiuixInput v-model="server" :disabled="running" />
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
          <DataLine :label="t('External address')" :value="progress.externalAddr || '-'" />
          <DataLine
            :label="t('Latency')"
            :value="progress.latencyMs > 0 ? `${progress.latencyMs} ms` : '-'"
          />
          <DataLine
            v-if="progress.isFinal && !progress.natTypeSupported"
            :label="t('NAT type detection')"
            :value="t('Not supported by server')"
          />
          <template v-else>
            <DataLine :label="t('NAT mapping')">
              <Badge v-if="progress.natMapping > 0" :tone="natMappingTone(progress.natMapping)">
                {{ natMappingDescription(progress.natMapping) }}
              </Badge>
              <AppSpinner v-else-if="running" />
              <template v-else>-</template>
            </DataLine>
            <DataLine :label="t('NAT filtering')">
              <Badge
                v-if="progress.natFiltering > 0"
                :tone="natFilteringTone(progress.natFiltering)"
              >
                {{ natFilteringDescription(progress.natFiltering) }}
              </Badge>
              <AppSpinner v-else-if="running" />
              <template v-else>-</template>
            </DataLine>
          </template>
        </template>

        <div v-if="!progress && running" class="hint" :class="styles.loadingHint">
          <AppSpinner /> {{ t("Binding...") }}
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
