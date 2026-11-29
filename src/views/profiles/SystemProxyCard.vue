<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watchEffect } from "vue";
import { MiuixSwitchPreference } from "miuix-vue";

import type { DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppCard, AppIcon } from "../../components/ui";
import styles from "../ProfileViews.module.css";

const { host } = defineProps<{
  host: DesktopHost;
}>();

const { t } = useI18n();
const status = shallowRef<{ available: boolean; enabled: boolean } | null>(null);
const busy = shallowRef(false);

let unmounted = false;
onBeforeUnmount(() => {
  unmounted = true;
});

watchEffect((onCleanup) => {
  const currentHost = host;
  let stale = false;
  currentHost.systemProxy
    .status()
    .then((value) => {
      if (!stale && !unmounted) {
        status.value = value;
      }
    })
    .catch(() => {});
  onCleanup(() => {
    stale = true;
  });
});

function setEnabled(value: boolean) {
  const currentHost = host;
  busy.value = true;
  currentHost.systemProxy
    .setEnabled(value)
    .then(() => currentHost.systemProxy.status())
    .then((next) => {
      if (!unmounted && host === currentHost) {
        status.value = next;
      }
    })
    .catch((error: unknown) => {
      if (!unmounted && host === currentHost) {
        showError(error);
      }
    })
    .finally(() => {
      if (!unmounted && host === currentHost) {
        busy.value = false;
      }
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
