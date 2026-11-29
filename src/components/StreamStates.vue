<script setup lang="ts">
import { isTerminalCode, type StreamSnapshot } from "../api/stream";
import { useStreamOutage } from "../app/hooks";
import { useI18n } from "../app/i18n";
import type { IconName } from "./iconPaths";
import StreamErrorBanner from "./StreamErrorBanner.vue";
import EmptyState from "./ui/EmptyState.vue";

const props = defineProps<{
  snapshot: StreamSnapshot<unknown>;
  loaded: boolean;
  empty: boolean;
  emptyIcon?: IconName;
  emptyMessage: string;
}>();

const { t } = useI18n();
const outage = useStreamOutage(
  () => props.snapshot,
  () => isTerminalCode(props.snapshot.errorCode),
);
</script>

<template>
  <StreamErrorBanner :error="outage" />
  <EmptyState v-if="!loaded && outage === null">
    {{ t("Loading...") }}
  </EmptyState>
  <EmptyState v-if="loaded && empty" :icon="emptyIcon">
    {{ emptyMessage }}
  </EmptyState>
</template>
