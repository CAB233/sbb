<script setup lang="ts">
import { onBeforeUnmount, shallowRef } from "vue";

import type { DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog } from "../../components/ui";
import { openUpdateDialog } from "./updateState";

const { modelValue, host } = defineProps<{
  modelValue: boolean;
  host: DesktopHost;
}>();

const { t } = useI18n();
const busy = shallowRef(false);

let unmounted = false;
onBeforeUnmount(() => {
  unmounted = true;
});

function decline() {
  if (busy.value) {
    return;
  }
  void host.updates.setPrompted().catch(showError);
}

function accept() {
  const currentHost = host;
  busy.value = true;
  currentHost.updates
    .setCheckUpdateEnabled(true)
    .then(() => currentHost.updates.check())
    .then((info) => {
      if (!unmounted && host === currentHost && info !== null) {
        openUpdateDialog();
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

function onUpdateModelValue(next: boolean) {
  if (!next) {
    decline();
  }
}
</script>

<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('Check Update')"
    :close-on-click-modal="!busy"
    :close-on-escape="!busy"
    @update:model-value="onUpdateModelValue"
  >
    <p class="dialog-message">
      {{ t("Would you like to enable automatic update checking from GitHub?") }}
    </p>
    <div class="row-actions dialog-actions">
      <AppButton :disabled="busy" @click="decline">
        {{ t("No, thanks") }}
      </AppButton>
      <AppButton variant="primary" :disabled="busy" @click="accept">
        {{ t("Ok") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
