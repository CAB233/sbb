<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";
import { MiuixDialog } from "miuix-vue";

import { acquireScrim, pushEscapeHandler } from "./overlay";
import styles from "./AppDialog.module.css";

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title?: string;
    summary?: string;
    closeOnClickModal?: boolean;
    closeOnEscape?: boolean;
    contentClass?: string;
  }>(),
  {
    title: "",
    summary: "",
    closeOnClickModal: true,
    closeOnEscape: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  open: [];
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
  if (!props.modelValue) {
    return;
  }
  emit("update:modelValue", false);
}

watch(
  () => [props.modelValue, props.closeOnEscape] as const,
  ([isOpen, allowEscape]) => {
    cleanup();
    if (!isOpen) {
      return;
    }
    releaseScrim = acquireScrim("dialog");
    if (allowEscape) {
      removeEscape = pushEscapeHandler(requestClose);
    }
  },
  { immediate: true },
);

onBeforeUnmount(cleanup);

function onUpdateModelValue(value: boolean) {
  emit("update:modelValue", value);
}
</script>

<template>
  <MiuixDialog
    :model-value="modelValue"
    :title="title"
    :summary="summary"
    :close-on-click-modal="closeOnClickModal"
    @update:model-value="onUpdateModelValue"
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
