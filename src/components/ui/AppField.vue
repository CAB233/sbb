<script setup lang="ts">
import { computed, useId } from "vue";

const { label, inputId } = defineProps<{
  label?: string;
  inputId?: string;
}>();

defineSlots<{
  label?: () => unknown;
  default?: (props: { id: string }) => unknown;
}>();

const generatedId = useId();
const controlId = computed(() => inputId ?? generatedId);
</script>

<template>
  <div class="field">
    <label v-if="label || $slots.label" class="field-label" :for="controlId">
      <slot name="label">{{ label }}</slot>
    </label>
    <slot :id="controlId" />
  </div>
</template>
