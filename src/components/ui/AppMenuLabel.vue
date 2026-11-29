<script setup lang="ts">
defineProps<{
  text?: string;
}>();
</script>

<template>
  <div class="menu-label">
    <slot>{{ text }}</slot>
  </div>
</template>
