<script setup lang="ts">
import { computed, ref } from "vue";

import { useI18n } from "../../app/i18n";
import AppIcon from "./AppIcon.vue";
import AppIconButton from "./AppIconButton.vue";
import styles from "./SearchInput.module.css";

const props = defineProps<{
  modelValue: string;
  placeholder?: string;
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const { t } = useI18n();
const inputRef = ref<HTMLInputElement | null>(null);

const resolvedPlaceholder = computed(() => props.placeholder ?? t("Search"));

function onInput(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).value);
}

function clear() {
  emit("update:modelValue", "");
  inputRef.value?.focus();
}
</script>

<template>
  <div class="search-input">
    <AppIcon name="search" :size="16" />
    <input
      ref="inputRef"
      class="input"
      :class="styles.searchField"
      type="search"
      :placeholder="resolvedPlaceholder"
      :aria-label="ariaLabel ?? resolvedPlaceholder"
      :value="modelValue"
      @input="onInput"
    />
    <AppIconButton
      v-if="modelValue.length > 0"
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
