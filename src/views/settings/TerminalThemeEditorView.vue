<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { useI18n } from "../../app/i18n";
import { loadTerminalConfig, saveTerminalConfig } from "../../lib/tailscaleSSH";
import { parseCustomTheme, type Scheme } from "../../lib/terminalTheme";
import styles from "../SettingsView.module.css";
import SettingsPageHeader from "./SettingsPageHeader.vue";

const CUSTOM_THEME_PLACEHOLDER = `{
  "background": "#1e1e1e",
  "foreground": "#d4d4d4",
  "cursor": "#d4d4d4",
  "selectionBackground": "#264f78"
}`;

const props = defineProps<{
  scheme: Scheme;
}>();

const { t } = useI18n();
const isDark = computed(() => props.scheme === "dark");

const value = ref("");

watch(
  () => props.scheme,
  (scheme) => {
    const config = loadTerminalConfig();
    value.value = scheme === "dark" ? config.darkThemeCustom : config.lightThemeCustom;
  },
  { immediate: true },
);

const invalid = computed(
  () => value.value.trim() !== "" && parseCustomTheme(value.value) === null,
);

function onInput(event: Event) {
  const next = (event.target as HTMLTextAreaElement).value;
  value.value = next;
  const latest = loadTerminalConfig();
  saveTerminalConfig(
    isDark.value ? { ...latest, darkThemeCustom: next } : { ...latest, lightThemeCustom: next },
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
