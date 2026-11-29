<script lang="ts">
import type { DelayTone } from "../../api/format";

export type BadgeTone = DelayTone | "danger" | "info" | "accent";
</script>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  tone?: BadgeTone;
  label?: string;
}>();

const toneClass = computed(() =>
  props.tone && props.tone !== "neutral" ? props.tone : undefined,
);
</script>

<template>
  <span class="badge" :class="toneClass">
    <slot>{{ label }}</slot>
  </span>
</template>
