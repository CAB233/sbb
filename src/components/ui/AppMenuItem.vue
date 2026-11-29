<script setup lang="ts">
import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";
import { injectMenuClose } from "./subMenuGroup";

const props = withDefaults(
  defineProps<{
    checked?: boolean;
    selected?: boolean;
    icon?: IconName;
    danger?: boolean;
    disabled?: boolean;
  }>(),
  {
    checked: false,
    selected: false,
    danger: false,
    disabled: false,
  },
);

const emit = defineEmits<{
  select: [event: MouseEvent];
}>();

const closeMenu = injectMenuClose();

function onClick(event: MouseEvent) {
  if (props.disabled) {
    return;
  }
  emit("select", event);
  closeMenu?.();
}
</script>

<template>
  <button
    type="button"
    role="menuitem"
    class="menu-item"
    :class="{ danger, selected: selected || checked }"
    :disabled="disabled"
    @click="onClick"
  >
    <span class="menu-check">
      <AppIcon v-if="checked" name="check" :size="13" />
      <AppIcon v-else-if="icon" :name="icon" :size="13" />
    </span>
    <slot />
  </button>
</template>
