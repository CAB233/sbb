<script setup lang="ts">
import { provideToolbarSlots } from "./toolbarSlots";

const props = defineProps<{
  lead: HTMLElement | null;
  end: HTMLElement | null;
}>();

provideToolbarSlots(
  () => props.lead,
  () => props.end,
);
</script>

<template>
  <slot />
</template>
