<script setup lang="ts">
import { isTerminalCode, type StreamSnapshot } from "../api/stream";
import { useStreamOutage } from "../app/hooks";
import StreamErrorBanner from "./StreamErrorBanner.vue";

const props = defineProps<{
  snapshot: StreamSnapshot<unknown>;
}>();

const outage = useStreamOutage(
  () => props.snapshot,
  () => isTerminalCode(props.snapshot.errorCode),
);
</script>

<template>
  <StreamErrorBanner :error="outage" />
</template>
