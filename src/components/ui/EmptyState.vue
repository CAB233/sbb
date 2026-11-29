<script setup lang="ts">
import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";

defineProps<{
  icon?: IconName;
  message?: string;
}>();
</script>

<template>
  <div class="empty-state">
    <AppIcon v-if="icon" :name="icon" :size="28" />
    <slot>{{ message }}</slot>
  </div>
</template>
