<script setup lang="ts">
import { computed, ref } from "vue";
import {
  MiuixCard,
  MiuixDropdownPreference,
  MiuixSmallTitle,
  MiuixSwitchPreference,
} from "miuix-vue";

import { useDesktopHost } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import {
  DEFAULT_TERMINAL_FONT_SIZE,
  loadTerminalConfig,
  saveTerminalConfig,
  type TerminalConfig,
} from "../../lib/tailscaleSSH";
import styles from "../SettingsView.module.css";
import SettingsPageHeader from "./SettingsPageHeader.vue";
import ThemeSchemeSection from "./ThemeSchemeSection.vue";

const FONT_SIZES = [8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32] as const;

const FONT_FAMILIES = [
  "Menlo",
  "Monaco",
  "SF Mono",
  "Consolas",
  "Cascadia Code",
  "Fira Code",
  "JetBrains Mono",
  "Source Code Pro",
  "IBM Plex Mono",
  "Roboto Mono",
  "Ubuntu Mono",
  "Courier New",
] as const;

const { t } = useI18n();
const host = useDesktopHost();
const config = ref<TerminalConfig>(loadTerminalConfig());

const fontFamilyItems = computed(() => [t("Default"), ...FONT_FAMILIES]);
const fontFamilyIndex = computed(() => {
  const index = (FONT_FAMILIES as readonly string[]).indexOf(config.value.fontFamily);
  return index === -1 ? 0 : index + 1;
});

const fontSizeItems = FONT_SIZES.map(String);
const fontSizeIndex = computed(() => {
  const index = (FONT_SIZES as readonly number[]).indexOf(config.value.fontSize);
  if (index !== -1) {
    return index;
  }
  const fallback = (FONT_SIZES as readonly number[]).indexOf(DEFAULT_TERMINAL_FONT_SIZE);
  return fallback === -1 ? 0 : fallback;
});

function update(patch: Partial<TerminalConfig>) {
  const next = { ...config.value, ...patch };
  config.value = next;
  saveTerminalConfig(next);
}

function onSelectFontFamily(index: number) {
  update({ fontFamily: index === 0 ? "" : (FONT_FAMILIES[index - 1] ?? "") });
}

function onSelectFontSize(index: number) {
  const size = FONT_SIZES[index];
  if (size !== undefined) {
    update({ fontSize: size });
  }
}
</script>

<template>
  <div class="page">
    <SettingsPageHeader
      :title="t('Terminal Configuration')"
      :back="host !== null ? 'settings/app' : 'settings/preferences'"
      :back-label="host !== null ? t('App') : t('Preferences')"
    />

    <div class="settings-stack">
      <ThemeSchemeSection
        scheme="light"
        :name="config.lightThemeName"
        :custom="config.lightThemeCustom"
        @change="update"
      />

      <ThemeSchemeSection
        scheme="dark"
        :name="config.darkThemeName"
        :custom="config.darkThemeCustom"
        @change="update"
      />

      <div class="miuix-section">
        <MiuixSmallTitle :text="t('Font')" />
        <MiuixCard :class="styles.groupCard">
          <MiuixDropdownPreference
            :title="t('Font family')"
            :items="fontFamilyItems"
            :model-value="fontFamilyIndex"
            @update:model-value="onSelectFontFamily"
          />

          <MiuixDropdownPreference
            :title="t('Font size')"
            :items="fontSizeItems"
            :model-value="fontSizeIndex"
            @update:model-value="onSelectFontSize"
          />
        </MiuixCard>
      </div>

      <div class="miuix-section">
        <MiuixSmallTitle :text="t('Symbol Bar')" />
        <MiuixCard :class="styles.groupCard">
          <MiuixSwitchPreference
            :title="t('Always show')"
            :model-value="config.symbolBarAlwaysShow"
            @update:model-value="update({ symbolBarAlwaysShow: $event })"
          />
        </MiuixCard>
      </div>
    </div>
  </div>
</template>
