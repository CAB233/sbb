<script setup lang="ts">
import { watch } from "vue";
import { MiuixDialog } from "miuix-vue";

import { acquireScrim, pushEscapeHandler } from "./overlay";
import styles from "./AppDialog.module.css";

const {
  title = "",
  summary = "",
  closeOnClickModal = true,
  closeOnEscape = true,
  contentClass,
} = defineProps<{
  title?: string;
  summary?: string;
  closeOnClickModal?: boolean;
  closeOnEscape?: boolean;
  contentClass?: string;
}>();

const open = defineModel<boolean>({ default: false });

const emit = defineEmits<{
  open: [];
  close: [];
}>();

defineSlots<{
  default?: (props: { close: () => void }) => unknown;
}>();

function requestClose() {
  if (!open.value) {
    return;
  }
  open.value = false;
}

watch(
  () => [open.value, closeOnEscape] as const,
  ([isOpen, allowEscape], _prev, onCleanup) => {
    if (!isOpen) {
      return;
    }
    const releaseScrim = acquireScrim("dialog");
    const removeEscape = allowEscape ? pushEscapeHandler(requestClose) : null;
    onCleanup(() => {
      releaseScrim();
      removeEscape?.();
    });
  },
  { immediate: true },
);
</script>

<template>
  <MiuixDialog
    v-model="open"
    :title="title"
    :summary="summary"
    :close-on-click-modal="closeOnClickModal"
    @open="emit('open')"
    @close="emit('close')"
  >
    <template #default="{ close }">
      <div :class="[styles.dialogBody, contentClass]">
        <slot :close="close" />
      </div>
    </template>
  </MiuixDialog>
</template>
