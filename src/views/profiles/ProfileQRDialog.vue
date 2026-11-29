<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import type { DesktopProfile } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, QRCode } from "../../components/ui";

const props = withDefaults(
  defineProps<{
    profile: DesktopProfile | null;
    modelValue?: boolean;
  }>(),
  {
    modelValue: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  close: [];
}>();

const { t } = useI18n();
const displayProfile = shallowRef<DesktopProfile | null>(props.profile);

watch(
  () => [props.modelValue, props.profile] as const,
  ([open, profile]) => {
    if (profile !== null && (open || displayProfile.value === null)) {
      displayProfile.value = profile;
    }
  },
  { immediate: true },
);

const importLink = computed(() => {
  const current = displayProfile.value;
  if (current === null || current.remoteUrl === undefined) {
    return null;
  }
  return `sing-box://import-remote-profile?url=${encodeURIComponent(current.remoteUrl)}#${encodeURIComponent(current.name)}`;
});

const isOpen = computed(() => props.modelValue && props.profile !== null);

function closeDialog() {
  emit("update:modelValue", false);
  emit("close");
}

function onDialogUpdate(next: boolean) {
  if (!next) {
    closeDialog();
  }
}
</script>

<template>
  <AppDialog
    :model-value="isOpen"
    :title="t('Share URL as QR Code')"
    @update:model-value="onDialogUpdate"
  >
    <QRCode v-if="importLink !== null" :value="importLink" />
    <div class="row-actions dialog-actions">
      <AppButton variant="primary" @click="closeDialog">
        {{ t("Close") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
