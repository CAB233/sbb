<script setup lang="ts">
import ReportDetailBody from "./ReportDetailBody.vue";

defineProps<{
  name: string;
  recordedAt: number | null;
}>();
</script>

<template>
  <ReportDetailBody kind="power" :name="name" :timestamp="recordedAt" />
</template>
