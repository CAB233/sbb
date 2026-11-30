<script setup lang="ts">
import { computed } from "vue";

import type { ThemePreference } from "../../app/context";
import { useI18n } from "../../app/i18n";
import AppSelect, { type SelectOption } from "./AppSelect.vue";

const model = defineModel<ThemePreference>({ required: true });

const emit = defineEmits<{
  change: [theme: ThemePreference];
}>();

const { t } = useI18n();

const options = computed<SelectOption<ThemePreference>[]>(() => [
  { value: "auto", label: t("System") },
  { value: "light", label: t("Light") },
  { value: "dark", label: t("Dark") },
]);

function onSelect(theme: ThemePreference) {
  emit("change", theme);
}
</script>

<template>
  <AppSelect
    v-model="model"
    :options="options"
    :aria-label="t('Appearance')"
    inline
    @change="onSelect"
  />
</template>
