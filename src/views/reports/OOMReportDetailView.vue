<script setup lang="ts">
import ReportDetailBody from "./ReportDetailBody.vue";

const { name, recordedAt } = defineProps<{
  name: string;
  recordedAt: number | null;
}>();
</script>

<template>
  <ReportDetailBody kind="oom" :name="name" :timestamp="recordedAt" />
</template>
