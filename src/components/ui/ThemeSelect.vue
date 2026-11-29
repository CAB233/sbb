<script setup lang="ts">
import { computed } from "vue";

import type { ThemePreference } from "../../app/context";
import { useI18n } from "../../app/i18n";
import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";

const props = defineProps<{
  modelValue: ThemePreference;
}>();

const emit = defineEmits<{
  "update:modelValue": [theme: ThemePreference];
  change: [theme: ThemePreference];
}>();

const { t } = useI18n();

const options = computed<readonly { value: ThemePreference; icon: IconName; title: string }[]>(
  () => [
    { value: "auto", icon: "brightness_auto", title: t("System") },
    { value: "light", icon: "light_mode", title: t("Light") },
    { value: "dark", icon: "dark_mode", title: t("Dark") },
  ],
);

function select(theme: ThemePreference) {
  if (theme !== props.modelValue) {
    emit("update:modelValue", theme);
    emit("change", theme);
  }
}
</script>

<template>
  <div class="icon-segmented" role="group" :aria-label="t('Appearance')">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :title="option.title"
      :aria-label="option.title"
      :aria-pressed="modelValue === option.value"
      :class="{ active: modelValue === option.value }"
      @click="select(option.value)"
    >
      <AppIcon :name="option.icon" :size="15" />
    </button>
  </div>
</template>
