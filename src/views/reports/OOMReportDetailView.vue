<script setup lang="ts">
import ReportDetailBody from "./ReportDetailBody.vue";

defineProps<{
  name: string;
  recordedAt: number | null;
}>();
</script>

<template>
  <ReportDetailBody kind="oom" :name="name" :timestamp="recordedAt" />
</template>
