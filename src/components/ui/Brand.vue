<script setup lang="ts">
withDefaults(
  defineProps<{
    product?: string | null;
  }>(),
  {
    product: "dashboard",
  },
);
</script>

<template>
  <div class="setup-brand">
    sing-box
    <small v-if="product !== null">{{ product }}</small>
  </div>
</template>
