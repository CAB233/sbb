<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";

import { clampToViewport, useOutsideAndEscapeDismiss } from "./popover";
import { provideMenuClose, provideSubMenuGroup } from "./subMenuGroup";
import type { ContextMenuPoint } from "./useContextMenu";

const props = defineProps<{
  point: ContextMenuPoint | null;
}>();

const emit = defineEmits<{
  "update:point": [point: ContextMenuPoint | null];
  close: [];
}>();

const menuRef = ref<HTMLDivElement | null>(null);
const position = ref<ContextMenuPoint>({ x: 0, y: 0 });
const open = computed(() => props.point !== null);

const subMenuGroup = provideSubMenuGroup();

function close() {
  subMenuGroup.setOpenId(null);
  emit("update:point", null);
  emit("close");
}

provideMenuClose(close);
useOutsideAndEscapeDismiss(() => [menuRef.value], open, close);

watch(
  () => props.point,
  async (nextPoint) => {
    if (nextPoint === null) {
      return;
    }
    position.value = { x: nextPoint.x, y: nextPoint.y };
    await nextTick();
    const menu = menuRef.value;
    if (!menu || props.point === null) {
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
      ref="menuRef"
      class="menu context-menu"
      role="menu"
      :style="{ left: `${position.x}px`, top: `${position.y}px` }"
      @keyup="onKeyUp"
    >
      <slot :close="close" />
    </div>
  </Teleport>
</template>
