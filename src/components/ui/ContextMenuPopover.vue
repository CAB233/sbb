<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";

import { clampToViewport, useOutsideAndEscapeDismiss } from "./popover";
import { provideMenuClose, provideSubMenuGroup } from "./subMenuGroup";
import type { ContextMenuPoint } from "./useContextMenu";

defineOptions({ inheritAttrs: false });

const point = defineModel<ContextMenuPoint | null>("point", { default: null });

const emit = defineEmits<{
  close: [];
}>();

defineSlots<{
  default?: (props: { close: () => void }) => unknown;
}>();

const menuRef = useTemplateRef<HTMLDivElement>("menu");
const position = shallowRef<ContextMenuPoint>({ x: 0, y: 0 });
const open = computed(() => point.value !== null);

const subMenuGroup = provideSubMenuGroup();

function close() {
  subMenuGroup.setOpenId(null);
  point.value = null;
  emit("close");
}

provideMenuClose(close);
useOutsideAndEscapeDismiss(() => [menuRef.value], open, close);

watch(
  point,
  async (nextPoint, _prev, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    if (nextPoint === null) {
      return;
    }
    position.value = { x: nextPoint.x, y: nextPoint.y };
    await nextTick();
    if (!active || point.value === null) {
      return;
    }
    const menu = menuRef.value;
    if (!menu) {
      return;
    }
    const rect = menu.getBoundingClientRect();
    const isRtl = getComputedStyle(document.documentElement).direction === "rtl";
    const preferredX = isRtl ? nextPoint.x - rect.width : nextPoint.x;
    const left = clampToViewport(preferredX, rect.width, window.innerWidth);
    const top = clampToViewport(nextPoint.y, rect.height, window.innerHeight);
    position.value = { x: left, y: top };
  },
  { immediate: true },
);

function onKeyUp(event: KeyboardEvent) {
  if (event.key === "Enter" || event.key === " ") {
    close();
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="point !== null"
      ref="menu"
      class="menu context-menu"
      role="menu"
      :style="{ left: `${position.x}px`, top: `${position.y}px` }"
      @keyup="onKeyUp"
    >
      <slot :close="close" />
    </div>
  </Teleport>
</template>
