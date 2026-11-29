<script setup lang="ts">
import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";
import { injectMenuClose } from "./subMenuGroup";

withDefaults(
  defineProps<{
    href: string;
    icon?: IconName;
    target?: string;
    rel?: string;
  }>(),
  {
    target: "_blank",
    rel: "noreferrer",
  },
);

const closeMenu = injectMenuClose();

function onClick() {
  closeMenu?.();
}
</script>

<template>
  <a
    class="menu-item"
    role="menuitem"
    :href="href"
    :target="target"
    :rel="rel"
    @click="onClick"
  >
    <span class="menu-check">
      <AppIcon v-if="icon" :name="icon" :size="13" />
    </span>
    <slot />
  </a>
</template>
