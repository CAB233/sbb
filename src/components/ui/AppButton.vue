<script setup lang="ts">
import { computed } from "vue";
import { MiuixButton, type MiuixButtonType } from "miuix-vue";

import styles from "./AppButton.module.css";

const props = withDefaults(
  defineProps<{
    variant?: "default" | "primary" | "danger";
    size?: "default" | "small";
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    href?: string;
    target?: string;
    rel?: string;
    title?: string;
    ariaLabel?: string;
    ariaExpanded?: boolean;
  }>(),
  {
    variant: "default",
    size: "default",
    type: "button",
    disabled: false,
  },
);

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();

const miuixType = computed<MiuixButtonType>(() =>
  props.variant === "primary" ? "primary" : "default",
);

const modifierClasses = computed(() => [
  styles.appButton,
  props.size === "small" ? "btn-small" : "btn-compact",
  props.variant === "danger" && "btn-danger",
]);

function onNativeClick(event: MouseEvent) {
  if (props.disabled) {
    event.preventDefault();
    return;
  }
  emit("click", event);
}
</script>

<template>
  <a
    v-if="href !== undefined"
    class="m-button"
    :class="[`m-button--${miuixType}`, disabled && 'm-button--disabled', modifierClasses]"
    :href="href"
    :target="target"
    :rel="rel"
    :title="title"
    :aria-label="ariaLabel"
    :aria-disabled="disabled || undefined"
    @click="onNativeClick"
  >
    <slot />
  </a>
  <button
    v-else-if="type !== 'button'"
    class="m-button"
    :class="[`m-button--${miuixType}`, disabled && 'm-button--disabled', modifierClasses]"
    :type="type"
    :disabled="disabled"
    :title="title"
    :aria-label="ariaLabel"
    :aria-expanded="ariaExpanded"
    @click="onNativeClick"
  >
    <slot />
  </button>
  <MiuixButton
    v-else
    :type="miuixType"
    :disabled="disabled"
    :class="modifierClasses"
    :title="title"
    :aria-label="ariaLabel"
    :aria-expanded="ariaExpanded"
    @click="emit('click', $event)"
  >
    <slot />
  </MiuixButton>
</template>
