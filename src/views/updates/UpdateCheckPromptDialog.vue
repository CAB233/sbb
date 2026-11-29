<script setup lang="ts">
import { ref } from "vue";

import type { DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog } from "../../components/ui";
import { openUpdateDialog } from "./updateState";

const props = defineProps<{
  modelValue: boolean;
  host: DesktopHost;
}>();

const { t } = useI18n();
const busy = ref(false);

function decline() {
  if (busy.value) {
    return;
  }
  void props.host.updates.setPrompted().catch(showError);
}

function accept() {
  busy.value = true;
  props.host.updates
    .setCheckUpdateEnabled(true)
    .then(() => props.host.updates.check())
    .then((info) => {
      if (info !== null) {
        openUpdateDialog();
      }
    })
    .catch(showError)
    .finally(() => {
      busy.value = false;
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
