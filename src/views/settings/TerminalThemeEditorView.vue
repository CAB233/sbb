<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import { useTerminalConfig } from "../../app/hooks";
import { useI18n } from "../../app/i18n";
import { saveTerminalConfig } from "../../lib/tailscaleSSH";
import { parseCustomTheme, type Scheme } from "../../lib/terminalTheme";
import styles from "../SettingsView.module.css";
import SettingsPageHeader from "./SettingsPageHeader.vue";

const CUSTOM_THEME_PLACEHOLDER = `{
  "background": "#1e1e1e",
  "foreground": "#d4d4d4",
  "cursor": "#d4d4d4",
  "selectionBackground": "#264f78"
}`;

const { scheme } = defineProps<{
  scheme: Scheme;
}>();

const { t } = useI18n();
const config = useTerminalConfig();
const isDark = computed(() => scheme === "dark");

const value = shallowRef("");

watch(
  [() => scheme, config],
  ([nextScheme, currentConfig]) => {
    const stored =
      nextScheme === "dark" ? currentConfig.darkThemeCustom : currentConfig.lightThemeCustom;
    if (stored !== value.value) {
      value.value = stored;
    }
  },
  { immediate: true },
);

const invalid = computed(
  () => value.value.trim() !== "" && parseCustomTheme(value.value) === null,
);

function onInput(event: Event) {
  const next = (event.target as HTMLTextAreaElement).value;
  value.value = next;
  saveTerminalConfig(
    isDark.value
      ? { ...config.value, darkThemeCustom: next }
      : { ...config.value, lightThemeCustom: next },
  );
}
</script>

<template>
  <div class="page">
    <SettingsPageHeader
      :title="t('Custom theme')"
      back="settings/preferences/terminal"
      :back-label="t('Terminal Configuration')"
    />
    <div class="settings-stack">
      <textarea
        class="input"
        :class="styles.themeEditor"
        spellcheck="false"
        autocapitalize="off"
        autocorrect="off"
        :placeholder="CUSTOM_THEME_PLACEHOLDER"
        :value="value"
        @input="onInput"
      />
      <span v-if="invalid" :class="styles.fieldError">
        {{ t("Invalid theme JSON") }}
      </span>
      <p :class="styles.themeEditorNote">
        {{ t("Colors use the xterm.js theme format.") }}{{ " " }}
        <a
          href="https://xtermjs.org/docs/api/terminal/interfaces/itheme/"
          target="_blank"
          rel="noreferrer"
        >
          {{ t("Learn more") }}
        </a>
      </p>
    </div>
  </div>
</template>
