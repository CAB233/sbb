<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";
import { MiuixBottomSheet } from "miuix-vue";

import { acquireScrim, pushEscapeHandler } from "./overlay";

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title?: string;
    allowDismiss?: boolean;
    closeOnClickModal?: boolean;
  }>(),
  {
    title: "",
    allowDismiss: true,
    closeOnClickModal: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  close: [];
}>();

let releaseScrim: (() => void) | null = null;
let removeEscape: (() => void) | null = null;

function cleanup() {
  releaseScrim?.();
  releaseScrim = null;
  removeEscape?.();
  removeEscape = null;
}

function requestClose() {
  if (!props.modelValue || !props.allowDismiss) {
    return;
  }
  emit("update:modelValue", false);
  emit("close");
}

watch(
  () => [props.modelValue, props.allowDismiss] as const,
  ([isOpen, canDismiss]) => {
    cleanup();
    if (!isOpen) {
      return;
    }
    releaseScrim = acquireScrim("dialog");
    if (canDismiss) {
      removeEscape = pushEscapeHandler(requestClose);
    }
  },
  { immediate: true },
);

onBeforeUnmount(cleanup);
</script>

<template>
  <MiuixBottomSheet
    :model-value="modelValue"
    :title="title"
    :allow-dismiss="allowDismiss"
    :close-on-click-modal="closeOnClickModal"
    @update:model-value="emit('update:modelValue', $event)"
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
