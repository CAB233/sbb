<script setup lang="ts">
import { computed } from "vue";

import { useStream } from "../api/stream";
import { useApi } from "../app/context";
import { useI18n } from "../app/i18n";
import { ServiceStatus_Type } from "../gen/daemon/started_service_pb";
import styles from "./DesktopToolbar.module.css";
import ToolbarUptime from "./ToolbarUptime.vue";
import AppIcon from "./ui/AppIcon.vue";
import AppIconButton from "./ui/AppIconButton.vue";

const emit = defineEmits<{
  disconnect: [];
}>();

const api = useApi();
const { t } = useI18n();
const serviceStatus = useStream(() => api.value.serviceStatus);
const started = computed(
  () => serviceStatus.value.data.status?.status === ServiceStatus_Type.STARTED,
);
</script>

<template>
  <div :class="styles.toolbarService">
    <AppIconButton
      :class="started ? styles.toolbarServiceButton : undefined"
      :title="t('Disconnect')"
      @click="emit('disconnect')"
    >
      <ToolbarUptime v-if="started" />
      <AppIcon name="cloud_off" />
    </AppIconButton>
  </div>
</template>
