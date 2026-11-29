<script setup lang="ts">
import { computed } from "vue";

import type { DelayTone } from "../../api/format";

const props = defineProps<{
  tone?: DelayTone;
}>();

const toneClass = computed(() =>
  props.tone && props.tone !== "neutral" ? props.tone : undefined,
);
</script>

<template>
  <span class="state-dot" :class="toneClass" />
</template>
