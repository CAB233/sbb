<script setup lang="ts">
import ReportFileBody from "./ReportFileBody.vue";

const { name, file, crashedAt } = defineProps<{
  name: string;
  file: string;
  crashedAt: number | null;
}>();
</script>

<template>
  <ReportFileBody kind="crash" :name="name" :file="file" :timestamp="crashedAt" />
</template>
