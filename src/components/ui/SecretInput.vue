<script setup lang="ts">
import { ref } from "vue";

import { useI18n } from "../../app/i18n";
import AppIcon from "./AppIcon.vue";
import AppIconButton from "./AppIconButton.vue";
import styles from "./SecretInput.module.css";

withDefaults(
  defineProps<{
    id?: string;
    modelValue: string;
    placeholder?: string;
    disabled?: boolean;
    autocomplete?: string;
  }>(),
  {
    disabled: false,
    autocomplete: "new-password",
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const { t } = useI18n();
const visible = ref(false);

function onInput(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).value);
}
</script>

<template>
  <div class="m-input" :class="[styles.secretField, disabled && styles.disabled]">
    <input
      :id="id"
      :class="styles.secretNative"
      :type="visible ? 'text' : 'password'"
      :autocomplete="autocomplete"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      @input="onInput"
    />
    <AppIconButton
      :class="styles.toggle"
      :title="visible ? t('Hide secret') : t('Show secret')"
      :aria-label="visible ? t('Hide secret') : t('Show secret')"
      :disabled="disabled"
      @click="visible = !visible"
    >
      <AppIcon :name="visible ? 'visibility_off' : 'visibility'" :size="16" />
    </AppIconButton>
  </div>
</template>
