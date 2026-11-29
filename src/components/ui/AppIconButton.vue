<script setup lang="ts">
import { MiuixIconButton } from "miuix-vue";

import styles from "./AppIconButton.module.css";

withDefaults(
  defineProps<{
    active?: boolean;
    danger?: boolean;
    disabled?: boolean;
    holdDown?: boolean;
    title?: string;
    ariaLabel?: string;
    ariaExpanded?: boolean;
  }>(),
  {
    active: false,
    danger: false,
    disabled: false,
    holdDown: false,
  },
);

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();
</script>

<template>
  <MiuixIconButton
    class="icon-button"
    :class="[
      styles.appIconButton,
      active && ['active', styles.active],
      danger && ['danger', styles.danger],
    ]"
    :disabled="disabled"
    :hold-down="holdDown || active"
    :title="title"
    :aria-label="ariaLabel ?? title"
    :aria-expanded="ariaExpanded"
    @click="emit('click', $event)"
  >
    <slot />
  </MiuixIconButton>
</template>
