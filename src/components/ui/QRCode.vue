<script setup lang="ts">
import { computed } from "vue";
import { encode as encodeQR } from "uqr";

const props = defineProps<{
  value: string;
}>();

const qr = computed(() => encodeQR(props.value, { border: 2 }));

const path = computed(() => {
  const parts: string[] = [];
  qr.value.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        parts.push(`M${x} ${y}h1v1h-1z`);
      }
    });
  });
  return parts.join("");
});
</script>

<template>
  <svg
    class="qr-code"
    :viewBox="`0 0 ${qr.size} ${qr.size}`"
    role="img"
    :aria-label="value"
  >
    <path :d="path" fill="currentColor" shape-rendering="crispEdges" style="color: #000" />
  </svg>
</template>
