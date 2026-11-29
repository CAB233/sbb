<script setup lang="ts">
import { computed, useId } from "vue";

const props = defineProps<{
  label?: string;
  inputId?: string;
}>();

const generatedId = useId();
const controlId = computed(() => props.inputId ?? generatedId);
</script>

<template>
  <div class="field">
    <label v-if="label || $slots.label" class="field-label" :for="controlId">
      <slot name="label">{{ label }}</slot>
    </label>
    <slot :id="controlId" />
  </div>
</template>
