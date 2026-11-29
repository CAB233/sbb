<script setup lang="ts">
import { computed } from "vue";

import { navigate } from "../app/context";
import { useI18n } from "../app/i18n";
import PageHeader from "./PageHeader.vue";

defineProps<{
  title: string;
}>();

const { t } = useI18n();

const back = computed(() => ({
  label: t("Tools"),
  onClick: () => navigate("tools"),
}));
</script>

<template>
  <PageHeader :title="title" :back="back">
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </PageHeader>
</template>
