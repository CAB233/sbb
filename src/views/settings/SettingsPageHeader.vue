<script setup lang="ts">
import { computed } from "vue";

import { navigate } from "../../app/context";
import { useI18n } from "../../app/i18n";
import PageHeader from "../../components/PageHeader.vue";

const {
  title,
  back = "settings",
  backLabel,
} = defineProps<{
  title: string;
  back?: string;
  backLabel?: string;
}>();

const { t } = useI18n();

const backConfig = computed(() => ({
  label: backLabel ?? t("Settings"),
  onClick: () => navigate(back),
}));
</script>

<template>
  <PageHeader :title="title" :back="backConfig">
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </PageHeader>
</template>
