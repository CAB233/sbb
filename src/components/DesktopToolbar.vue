<script setup lang="ts">
import { ref, watch } from "vue";

import styles from "./DesktopToolbar.module.css";

withDefaults(
  defineProps<{
    title?: string;
    window?: boolean;
  }>(),
  {
    window: false,
  },
);

const emit = defineEmits<{
  leadEl: [el: HTMLElement | null];
  endEl: [el: HTMLElement | null];
}>();

const leadEl = ref<HTMLElement | null>(null);
const endEl = ref<HTMLElement | null>(null);

watch(leadEl, (el) => emit("leadEl", el), { immediate: true });
watch(endEl, (el) => emit("endEl", el), { immediate: true });

defineExpose({ leadEl, endEl });
</script>

<template>
  <header :class="[styles.toolbar, window && styles.toolbarWindow]">
    <div :class="styles.toolbarSection">
      <slot name="picker" />
      <slot name="controls" />
      <div ref="leadEl" :class="styles.toolbarLead" />
      <div v-if="title !== undefined || $slots.title" :class="styles.toolbarTitle">
        <slot name="title">{{ title }}</slot>
      </div>
      <slot name="title-controls" />
    </div>
    <div ref="endEl" :class="[styles.toolbarSection, styles.toolbarEnd]" />
  </header>
</template>
