<script setup lang="ts">
import { computed, ref } from "vue";

import { useStream } from "../api/stream";
import { useApi } from "../app/context";
import { useDesktopProfiles, type DesktopHost } from "../app/desktop";
import { showError } from "../app/errorStore";
import { useI18n } from "../app/i18n";
import { ServiceStatus_Type } from "../gen/daemon/started_service_pb";
import styles from "./DesktopToolbar.module.css";
import ToolbarUptime from "./ToolbarUptime.vue";
import AppIcon from "./ui/AppIcon.vue";
import AppIconButton from "./ui/AppIconButton.vue";
import AppSpinner from "./ui/AppSpinner.vue";

const props = defineProps<{
  host: DesktopHost;
}>();

const api = useApi();
const { t } = useI18n();
const serviceStatus = useStream(() => api.value.serviceStatus);
const profilesState = useDesktopProfiles(() => props.host);
const busy = ref(false);

const statusType = computed(
  () => serviceStatus.value.data.status?.status ?? ServiceStatus_Type.IDLE,
);
const started = computed(() => statusType.value === ServiceStatus_Type.STARTED);
const transitioning = computed(
  () =>
    statusType.value === ServiceStatus_Type.STARTING ||
    statusType.value === ServiceStatus_Type.STOPPING,
);

function run(action: () => Promise<void>) {
  busy.value = true;
  action()
    .catch(showError)
    .finally(() => {
      api.value.serviceStatus.reconnectNow();
      busy.value = false;
    });
}
</script>

<template>
  <div :class="styles.toolbarService">
    <span v-if="transitioning" :class="styles.toolbarSpinner">
      <AppSpinner :size="16" />
    </span>
    <AppIconButton
      v-else-if="started"
      :class="styles.toolbarServiceButton"
      :title="t('Stop')"
      :disabled="busy"
      @click="run(() => host.service.stop())"
    >
      <ToolbarUptime />
      <AppIcon name="stop" />
    </AppIconButton>
    <AppIconButton
      v-else
      :title="t('Start')"
      :disabled="busy || profilesState.profiles.length === 0"
      @click="run(() => host.service.start())"
    >
      <AppIcon name="play_arrow" />
    </AppIconButton>
  </div>
</template>
