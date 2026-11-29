<script setup lang="ts">
import { shallowRef } from "vue";

import { useI18n } from "../../app/i18n";
import AppIcon from "./AppIcon.vue";
import AppIconButton from "./AppIconButton.vue";
import styles from "./SecretInput.module.css";

const {
  id,
  placeholder,
  disabled = false,
  autocomplete = "new-password",
} = defineProps<{
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  autocomplete?: string;
}>();

const model = defineModel<string>({ required: true });

const { t } = useI18n();
const visible = shallowRef(false);
</script>

<template>
  <div class="m-input" :class="[styles.secretField, disabled && styles.disabled]">
    <input
      :id="id"
      v-model="model"
      :class="styles.secretNative"
      :type="visible ? 'text' : 'password'"
      :autocomplete="autocomplete"
      :placeholder="placeholder"
      :disabled="disabled"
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
