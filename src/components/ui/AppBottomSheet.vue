<script setup lang="ts">
import { watch } from "vue";
import { MiuixBottomSheet } from "miuix-vue";

import { acquireScrim, pushEscapeHandler } from "./overlay";

const {
  title = "",
  allowDismiss = true,
  closeOnClickModal = true,
} = defineProps<{
  title?: string;
  allowDismiss?: boolean;
  closeOnClickModal?: boolean;
}>();

const open = defineModel<boolean>({ default: false });

const emit = defineEmits<{
  close: [];
}>();

defineSlots<{
  "start-action"?: () => unknown;
  "end-action"?: () => unknown;
  default?: (props: { close: () => void }) => unknown;
}>();

function requestClose() {
  if (!open.value || !allowDismiss) {
    return;
  }
  open.value = false;
  emit("close");
}

watch(
  () => [open.value, allowDismiss] as const,
  ([isOpen, canDismiss], _prev, onCleanup) => {
    if (!isOpen) {
      return;
    }
    const releaseScrim = acquireScrim("dialog");
    const removeEscape = canDismiss ? pushEscapeHandler(requestClose) : null;
    onCleanup(() => {
      releaseScrim();
      removeEscape?.();
    });
  },
  { immediate: true },
);
</script>

<template>
  <MiuixBottomSheet
    v-model="open"
    :title="title"
    :allow-dismiss="allowDismiss"
    :close-on-click-modal="closeOnClickModal"
    @close="emit('close')"
  >
    <template v-if="$slots['start-action']" #start-action>
      <slot name="start-action" />
    </template>
    <template v-if="$slots['end-action']" #end-action>
      <slot name="end-action" />
    </template>
    <template #default="{ close }">
      <slot :close="close" />
    </template>
  </MiuixBottomSheet>
</template>
