<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { MiuixInput } from "miuix-vue";

import {
  natFilteringDescription,
  natFilteringTone,
  natMappingDescription,
  natMappingTone,
} from "../../api/format";
import { useStream } from "../../api/stream";
import { useApi } from "../../app/context";
import { useLocalDesktopHost } from "../../app/desktop";
import { useStreamingAction } from "../../app/hooks";
import { useI18n } from "../../app/i18n";
import ToolsPageHeader from "../../components/ToolsPageHeader.vue";
import {
  AppButton,
  AppCard,
  AppField,
  AppIcon,
  AppSpinner,
  Badge,
  DataLine,
} from "../../components/ui";
import { ServiceStatus_Type, type STUNTestProgress } from "../../gen/daemon/started_service_pb";
import styles from "../TailscaleView.module.css";
import OutboundPicker from "./OutboundPicker.vue";

const STUN_DEFAULT_SERVER = "stun.voipgate.com:3478";

const api = useApi();
const { t } = useI18n();
const host = useLocalDesktopHost();
const serviceStatus = useStream(() => api.value.serviceStatus);
const started = computed(
  () => serviceStatus.value.data.status?.status === ServiceStatus_Type.STARTED,
);
const standalone = computed(() => host.value !== null && !started.value);

const server = shallowRef(STUN_DEFAULT_SERVER);
const outboundTag = shallowRef("");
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
        <OutboundPicker v-if="!standalone" v-model="outboundTag" :disabled="running" />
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
  </div>
</template>
