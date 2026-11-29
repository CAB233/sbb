<script setup lang="ts">
import { MiuixProgressIndicator } from "miuix-vue";

withDefaults(
  defineProps<{
    type?: "linear" | "circular" | "infinite";
    progress?: number | null;
    size?: number;
    strokeWidth?: number;
    color?: string;
  }>(),
  {
    type: "infinite",
    progress: null,
    size: 18,
    strokeWidth: 2,
    color: "currentColor",
  },
);
</script>

<template>
  <MiuixProgressIndicator
    class="spinner"
    :type="type"
    :progress="progress"
    :size="size"
    :stroke-width="strokeWidth"
    :color="color"
  />
</template>
