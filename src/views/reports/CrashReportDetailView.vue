<script setup lang="ts">
import ReportDetailBody from "./ReportDetailBody.vue";

const { name, crashedAt } = defineProps<{
  name: string;
  crashedAt: number | null;
}>();
</script>

<template>
  <ReportDetailBody kind="crash" :name="name" :timestamp="crashedAt" />
</template>
