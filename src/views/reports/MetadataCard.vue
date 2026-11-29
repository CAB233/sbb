<script setup lang="ts">
import { computed } from "vue";
import { MiuixCard } from "miuix-vue";

import { useI18n } from "../../app/i18n";
import { DataLine, EmptyState } from "../../components/ui";
import crashStyles from "../CrashReportsView.module.css";

const { content } = defineProps<{
  content: string;
}>();

const { t } = useI18n();

const parsed = computed(() => {
  try {
    const raw: unknown = JSON.parse(content);
    if (raw !== null && typeof raw === "object" && !Array.isArray(raw)) {
      const entries: [string, string][] = [];
      for (const [key, value] of Object.entries(raw)) {
        const text = value === null ? "" : String(value);
        if (text !== "") {
          entries.push([key, text]);
        }
      }
      return { valid: true as const, entries };
    }
    return { valid: true as const, entries: [] as [string, string][] };
  } catch {
    return { valid: false as const, entries: [] as [string, string][] };
  }
});
</script>

<template>
  <pre v-if="!parsed.valid" :class="crashStyles.fileContent">{{ content }}</pre>
  <EmptyState v-else-if="parsed.entries.length === 0">{{ t("Empty") }}</EmptyState>
  <MiuixCard v-else>
    <div :class="crashStyles.metadataCard">
      <DataLine
        v-for="[key, value] in parsed.entries"
        :key="key"
        :label="key"
        :value="value"
      />
    </div>
  </MiuixCard>
</template>
