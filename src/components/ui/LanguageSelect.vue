<script setup lang="ts">
import { computed } from "vue";

import { LANGUAGES, useI18n, type LanguagePreference } from "../../app/i18n";
import AppSelect, { type SelectOption } from "./AppSelect.vue";

withDefaults(
  defineProps<{
    inline?: boolean;
  }>(),
  {
    inline: true,
  },
);

const { t, preference, setPreference } = useI18n();

const options = computed<SelectOption<LanguagePreference>[]>(() => [
  { value: "auto", label: t("System") },
  ...LANGUAGES.map((language) => ({
    value: language.value,
    label: language.label,
  })),
]);
</script>

<template>
  <AppSelect
    :inline="inline"
    :options="options"
    :model-value="preference"
    :aria-label="t('Language')"
    @update:model-value="setPreference"
  />
</template>
