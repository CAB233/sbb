<script setup lang="ts">
import { MiuixCard } from "miuix-vue";

import styles from "./DetailSection.module.css";

defineProps<{
  title?: string;
}>();
</script>

<template>
  <div
    v-if="title || $slots.title || $slots.accessory"
    class="drawer-section"
    :class="$slots.accessory && styles.header"
  >
    <slot name="title">{{ title }}</slot>
    <span v-if="$slots.accessory" :class="styles.accessory">
      <slot name="accessory" />
    </span>
  </div>
  <MiuixCard :class="styles.sectionCard">
    <slot />
  </MiuixCard>
</template>
