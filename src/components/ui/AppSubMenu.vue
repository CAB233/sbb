<script setup lang="ts">
import { computed, nextTick, shallowRef, useId, useTemplateRef, watch } from "vue";

import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";
import { injectSubMenuGroup } from "./subMenuGroup";
import styles from "./AppSubMenu.module.css";

const VIEWPORT_MARGIN = 8;
const MIN_PANEL_WIDTH = 176;

const { label, icon } = defineProps<{
  label?: string;
  icon?: IconName;
}>();

const id = useId();
const group = injectSubMenuGroup();
const localOpen = shallowRef(false);
const rootRef = useTemplateRef<HTMLDivElement>("root");
const panelRef = useTemplateRef<HTMLDivElement>("panel");
const layout = shallowRef<"side" | "flip" | "inline">("side");
const verticalShift = shallowRef(0);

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

function resolveSideLayout(requiredWidth: number): "side" | "flip" | "inline" {
  const root = rootRef.value;
  const parentMenu = root?.closest(".menu") ?? root;
  if (!parentMenu) {
    return "side";
  }
  const parentRect = parentMenu.getBoundingClientRect();
  const isRtl = getComputedStyle(parentMenu).direction === "rtl";
  const spaceLeft = parentRect.left - VIEWPORT_MARGIN;
  const spaceRight = window.innerWidth - parentRect.right - VIEWPORT_MARGIN;
  const spacePreferred = isRtl ? spaceRight : spaceLeft;
  const spaceOpposite = isRtl ? spaceLeft : spaceRight;

  if (spacePreferred >= requiredWidth) {
    return "side";
  }
  if (spaceOpposite >= requiredWidth) {
    return "flip";
  }
  return "inline";
}

function updateLayout(measuredWidth?: number) {
  const requiredWidth = Math.max(MIN_PANEL_WIDTH, measuredWidth ?? MIN_PANEL_WIDTH);
  const nextLayout = resolveSideLayout(requiredWidth);
  layout.value = nextLayout;
  verticalShift.value = 0;

  if (nextLayout === "inline") {
    return;
  }
  const panel = panelRef.value;
  if (!panel) {
    return;
  }
  const rect = panel.getBoundingClientRect();
  if (rect.width > requiredWidth && resolveSideLayout(rect.width) === "inline") {
    layout.value = "inline";
    verticalShift.value = 0;
    return;
  }
  const overflowBottom = rect.bottom - (window.innerHeight - VIEWPORT_MARGIN);
  if (overflowBottom > 0) {
    const maxShiftUp = Math.max(0, rect.top - VIEWPORT_MARGIN);
    verticalShift.value = -Math.min(overflowBottom, maxShiftUp);
  }
}

watch(open, async (isOpen, _prev, onCleanup) => {
  let active = true;
  let removeResize: (() => void) | null = null;
  onCleanup(() => {
    active = false;
    removeResize?.();
    removeResize = null;
  });
  verticalShift.value = 0;
  if (!isOpen) {
    layout.value = "side";
    return;
  }
  layout.value = resolveSideLayout(MIN_PANEL_WIDTH);
  await nextTick();
  if (!active || !open.value) {
    return;
  }
  const panel = panelRef.value;
  if (panel && layout.value !== "inline") {
    updateLayout(panel.getBoundingClientRect().width);
  }
  const onResize = () => {
    if (!open.value) {
      return;
    }
    const current = panelRef.value;
    updateLayout(
      current && layout.value !== "inline" ? current.getBoundingClientRect().width : undefined,
    );
  };
  window.addEventListener("resize", onResize);
  removeResize = () => {
    window.removeEventListener("resize", onResize);
  };
});

const panelStyle = computed(() =>
  layout.value !== "inline" && verticalShift.value !== 0
    ? { transform: `translateY(${verticalShift.value}px)` }
    : undefined,
);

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
    ref="root"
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
      <span
        class="submenu-arrow"
        :class="open && layout === 'inline' && styles.arrowExpanded"
      >
        <AppIcon name="keyboard_arrow_right" :size="12" />
      </span>
    </button>
    <div
      v-if="open"
      ref="panel"
      class="menu submenu-panel"
      :class="[
        layout === 'flip' && styles.submenuFlip,
        layout === 'inline' && styles.submenuInline,
      ]"
      :data-submenu-inline="layout === 'inline' ? '' : undefined"
      :style="panelStyle"
      role="menu"
    >
      <slot />
    </div>
  </div>
</template>
