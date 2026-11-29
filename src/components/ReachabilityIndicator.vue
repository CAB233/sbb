<script setup lang="ts">
import { computed } from "vue";

import { normalizeServerUrl } from "../api/config";
import { useDiagnosedConnectError } from "../app/connectError";
import { useI18n } from "../app/i18n";
import styles from "./ReachabilityIndicator.module.css";
import type { Reachability } from "./useServerReachability";
import AppSpinner from "./ui/AppSpinner.vue";
import StateDot from "./ui/StateDot.vue";

const props = defineProps<{
  reachability: Reachability;
  url: string;
}>();

const { t } = useI18n();

const detail = useDiagnosedConnectError(
  () => props.reachability.error,
  () => normalizeServerUrl(props.url),
);

const statusText = computed(() => {
  if (props.reachability.status === "checking") {
    return t("Checking...");
  }
  if (props.reachability.status === "online") {
    return t("Available");
  }
  return detail.value ?? t("Unavailable");
});
</script>

<template>
  <div
    v-if="reachability.status !== 'idle'"
    :class="[styles.reachability, styles[reachability.status]]"
  >
    <AppSpinner
      v-if="reachability.status === 'checking'"
      :size="14"
      :stroke-width="1.8"
      :class="styles.spinner"
    />
    <StateDot
      v-else
      :tone="reachability.status === 'online' ? 'good' : 'bad'"
      :class="styles.dot"
    />
    <span>{{ statusText }}</span>
  </div>
</template>
