<script setup lang="ts">
import { computed, nextTick, shallowRef, useId, useTemplateRef, watch } from "vue";

import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";
import { injectSubMenuGroup } from "./subMenuGroup";
import styles from "./AppSubMenu.module.css";

const { label, icon } = defineProps<{
  label?: string;
  icon?: IconName;
}>();

const id = useId();
const group = injectSubMenuGroup();
const localOpen = shallowRef(false);
const panelRef = useTemplateRef<HTMLDivElement>("panel");
const flipped = shallowRef(false);

const open = computed(() => (group ? group.openId.value === id : localOpen.value));

function setOpen(next: boolean) {
  if (!group) {
    localOpen.value = next;
  } else if (next) {
    group.setOpenId(id);
  } else if (group.openId.value === id) {
    group.setOpenId(null);
  }
}

watch(open, async (isOpen, _prev, onCleanup) => {
  let active = true;
  onCleanup(() => {
    active = false;
  });
  flipped.value = false;
  if (!isOpen) {
    return;
  }
  await nextTick();
  if (!active || !open.value) {
    return;
  }
  const panel = panelRef.value;
  if (!panel) {
    return;
  }
  const rect = panel.getBoundingClientRect();
  if (rect.left < 8 || rect.right > window.innerWidth - 8) {
    flipped.value = true;
  }
});

function onPointerEnter(event: PointerEvent) {
  if (event.pointerType === "mouse") {
    setOpen(true);
  }
}

function onPointerLeave(event: PointerEvent) {
  if (event.pointerType === "mouse") {
    setOpen(false);
  }
}

function onToggleClick(event: MouseEvent) {
  event.stopPropagation();
  setOpen(!open.value);
}
</script>

<template>
  <div
    class="submenu"
    @pointerenter="onPointerEnter"
    @pointerleave="onPointerLeave"
  >
    <button
      type="button"
      class="menu-item"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="onToggleClick"
    >
      <span class="menu-check">
        <AppIcon v-if="icon" :name="icon" :size="13" />
      </span>
      <slot name="label">{{ label }}</slot>
      <span class="submenu-arrow">
        <AppIcon name="keyboard_arrow_right" :size="12" />
      </span>
    </button>
    <div
      v-if="open"
      ref="panel"
      class="menu submenu-panel"
      :class="flipped && styles.submenuFlip"
      role="menu"
    >
      <slot />
    </div>
  </div>
</template>
