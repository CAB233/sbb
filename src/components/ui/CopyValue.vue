<script setup lang="ts">
import { showSnackbar } from "miuix-vue";

import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import AppIcon from "./AppIcon.vue";
import AppIconButton from "./AppIconButton.vue";

const props = defineProps<{
  value: string;
}>();

const { t } = useI18n();

function copy() {
  void Promise.resolve()
    .then(() => navigator.clipboard.writeText(props.value))
    .then(() => {
      const preview =
        props.value.length > 36 ? `${props.value.slice(0, 36)}…` : props.value;
      void showSnackbar({
        message: `${t("Copy")}: ${preview}`,
        duration: "short",
      });
    })
    .catch(showError);
}
</script>

<template>
  <span class="copy-value">
    <span>{{ value }}</span>
    <AppIconButton :title="t('Copy')" :aria-label="t('Copy')" @click="copy">
      <AppIcon name="content_copy" :size="14" />
    </AppIconButton>
  </span>
</template>
