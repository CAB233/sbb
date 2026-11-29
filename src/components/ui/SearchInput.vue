<script setup lang="ts">
import { computed, useTemplateRef } from "vue";

import { useI18n } from "../../app/i18n";
import AppIcon from "./AppIcon.vue";
import AppIconButton from "./AppIconButton.vue";
import styles from "./SearchInput.module.css";

const { placeholder, ariaLabel } = defineProps<{
  placeholder?: string;
  ariaLabel?: string;
}>();

const model = defineModel<string>({ required: true });

const { t } = useI18n();
const inputRef = useTemplateRef<HTMLInputElement>("input");

const resolvedPlaceholder = computed(() => placeholder ?? t("Search"));

function clear() {
  model.value = "";
  inputRef.value?.focus();
}
</script>

<template>
  <div class="search-input">
    <AppIcon name="search" :size="16" />
    <input
      ref="input"
      v-model="model"
      class="input"
      :class="styles.searchField"
      type="search"
      :placeholder="resolvedPlaceholder"
      :aria-label="ariaLabel ?? resolvedPlaceholder"
    />
    <AppIconButton
      v-if="model.length > 0"
      class="search-input-clear"
      :class="styles.clearButton"
      :title="t('Close')"
      :aria-label="t('Close')"
      @click="clear"
    >
      <AppIcon name="close" :size="14" />
    </AppIconButton>
  </div>
</template>
