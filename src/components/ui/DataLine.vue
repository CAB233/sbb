<script setup lang="ts">
defineProps<{
  label?: string;
  value?: string | number;
  mono?: boolean;
}>();
</script>

<template>
  <div class="data-line">
    <span class="label">
      <slot name="label">{{ label }}</slot>
    </span>
    <span class="value" :class="{ mono }">
      <slot name="value">
        <slot>{{ value }}</slot>
      </slot>
    </span>
  </div>
</template>
