<script setup lang="ts">
import ReportFileBody from "./ReportFileBody.vue";

const { name, file, recordedAt } = defineProps<{
  name: string;
  file: string;
  recordedAt: number | null;
}>();
</script>

<template>
  <ReportFileBody kind="power" :name="name" :file="file" :timestamp="recordedAt" />
</template>
