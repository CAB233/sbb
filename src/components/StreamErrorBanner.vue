<script setup lang="ts">
import AppIcon from "./ui/AppIcon.vue";

defineProps<{
  error: string | null;
}>();
</script>

<template>
  <div v-if="error !== null" class="banner error">
    <AppIcon name="warning_amber" />
    <div>{{ error }}</div>
  </div>
</template>
