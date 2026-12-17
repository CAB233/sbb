<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from "vue";
import { MiuixSurface, MiuixTopAppBar } from "miuix-vue";

import { useIsMobile } from "../../app/context";
import AppIcon from "./AppIcon.vue";
import AppIconButton from "./AppIconButton.vue";
import { acquireScrim, pushEscapeHandler } from "./overlay";
import styles from "./DetailShell.module.css";

defineOptions({ inheritAttrs: false });

const {
  open = true,
  backLabel,
  title = "",
  subtitle,
} = defineProps<{
  open?: boolean;
  backLabel: string;
  title?: string;
  subtitle?: string;
}>();

const emit = defineEmits<{
  close: [];
}>();

defineSlots<{
  title?: () => unknown;
  subtitle?: () => unknown;
  accessory?: () => unknown;
  default?: () => unknown;
}>();

const isMobile = useIsMobile();
const drawerHostRef = useTemplateRef<HTMLDivElement>("drawerHost");

watch(
  () => [open, isMobile.value] as const,
  async ([isOpen, mobile], _prev, onCleanup) => {
    if (!isOpen || mobile) {
      return;
    }
    let active = true;
    const releaseScrim = acquireScrim("drawer");
    const removeEscape = pushEscapeHandler(() => emit("close"));
    onCleanup(() => {
      active = false;
      releaseScrim();
      removeEscape();
    });
    await nextTick();
    if (active) {
      drawerHostRef.value?.focus();
    }
  },
  { immediate: true },
);

function onBackdropPointerDown(event: PointerEvent) {
  if (event.target === event.currentTarget) {
    emit("close");
  }
}
</script>

<template>
  <div v-if="open && isMobile" class="page" data-swipe-nav-ignore>
    <MiuixTopAppBar
      class="miuix-top-bar"
      :class="styles.mobileBar"
      color="var(--surface-bar)"
      :title="$slots.title ? '' : title"
      :subtitle="subtitle"
    >
      <template #navigation>
        <AppIconButton
          class="back-button"
          :aria-label="backLabel"
          @click="emit('close')"
        >
          <AppIcon name="arrow_back" :size="20" />
        </AppIconButton>
      </template>
      <template v-if="$slots.accessory" #actions>
        <slot name="accessory" />
      </template>
      <template v-if="$slots.title" #bottom>
        <div :class="styles.mobileRichTitle">
          <h1 class="page-title"><slot name="title" /></h1>
        </div>
      </template>
    </MiuixTopAppBar>
    <slot name="subtitle" />
    <slot />
  </div>

  <Teleport v-else-if="open" to="body">
    <div class="drawer-backdrop" @pointerdown="onBackdropPointerDown">
      <div
        ref="drawerHost"
        class="drawer"
        role="dialog"
        aria-modal="true"
        :aria-label="title || backLabel"
        tabindex="-1"
      >
        <MiuixSurface color="transparent" content-color="var(--text)">
          <h3 :class="styles.drawerTitle">
            <slot name="title">{{ title }}</slot>
            <span v-if="$slots.accessory" :class="styles.drawerAccessory">
              <slot name="accessory" />
            </span>
          </h3>
          <slot name="subtitle">
            <p v-if="subtitle" class="hint">{{ subtitle }}</p>
          </slot>
          <slot />
        </MiuixSurface>
      </div>
    </div>
  </Teleport>
</template>
