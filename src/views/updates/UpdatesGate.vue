<script setup lang="ts">
import { watch } from "vue";

import type { DesktopHost } from "../../app/desktop";
import UpdateCheckPromptDialog from "./UpdateCheckPromptDialog.vue";
import UpdateDialog from "./UpdateDialog.vue";
import { openUpdateDialog, useUpdateDialogVisible, useUpdatesState } from "./updateState";

defineOptions({ inheritAttrs: false });

const { host } = defineProps<{
  host: DesktopHost;
}>();

const state = useUpdatesState(() => host);
const dialogVisible = useUpdateDialogVisible();

watch(
  () => host,
  (currentHost, _prev, onCleanup) => {
    const unsubscribe = currentHost.updates.onPresentRequested(openUpdateDialog);
    onCleanup(unsubscribe);
  },
  { immediate: true },
);

watch(
  [dialogVisible, () => state.value?.info?.versionName, () => host] as const,
  ([visible, version, currentHost]) => {
    if (visible && version !== undefined) {
      void currentHost.updates.markShown().catch(() => {});
    }
  },
  { immediate: true },
);
</script>

<template>
  <template v-if="state !== null && state.supported">
    <UpdateCheckPromptDialog :model-value="!state.prompted" :host="host" />
    <UpdateDialog
      :model-value="dialogVisible && state.info !== null"
      :host="host"
      :info="state.info"
      :state="state"
    />
  </template>
</template>
