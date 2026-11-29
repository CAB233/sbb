<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import type { DesktopProfile } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, QRCode } from "../../components/ui";

const { profile } = defineProps<{
  profile: DesktopProfile | null;
}>();

const model = defineModel<boolean>({ default: true });

const emit = defineEmits<{
  close: [];
}>();

const { t } = useI18n();
const displayProfile = shallowRef<DesktopProfile | null>(profile);

watch(
  () => [model.value, profile] as const,
  ([open, nextProfile]) => {
    if (nextProfile !== null && (open || displayProfile.value === null)) {
      displayProfile.value = nextProfile;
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

const isOpen = computed(() => model.value && profile !== null);

function closeDialog() {
  model.value = false;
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
