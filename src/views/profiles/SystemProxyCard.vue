<script setup lang="ts">
import { ref, shallowRef, watchEffect } from "vue";
import { MiuixSwitchPreference } from "miuix-vue";

import type { DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppCard, AppIcon } from "../../components/ui";
import styles from "../ProfileViews.module.css";

const props = defineProps<{
  host: DesktopHost;
}>();

const { t } = useI18n();
const status = shallowRef<{ available: boolean; enabled: boolean } | null>(null);
const busy = ref(false);

watchEffect((onCleanup) => {
  const host = props.host;
  let stale = false;
  host.systemProxy
    .status()
    .then((value) => {
      if (!stale) {
        status.value = value;
      }
    })
    .catch(() => {});
  onCleanup(() => {
    stale = true;
  });
});

function setEnabled(value: boolean) {
  busy.value = true;
  props.host.systemProxy
    .setEnabled(value)
    .then(() => props.host.systemProxy.status())
    .then((next) => {
      status.value = next;
    })
    .catch(showError)
    .finally(() => {
      busy.value = false;
    });
}
</script>

<template>
  <AppCard v-if="status !== null && status.available" wide no-padding>
    <MiuixSwitchPreference
      :model-value="status.enabled"
      :title="t('System HTTP Proxy')"
      :disabled="busy"
      @update:model-value="setEnabled"
    >
      <template #start>
        <AppIcon name="router" :size="18" :class="styles.proxyIcon" />
      </template>
    </MiuixSwitchPreference>
  </AppCard>
</template>
