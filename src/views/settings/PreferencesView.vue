<script setup lang="ts">
import {
  MiuixArrowPreference,
  MiuixBasicComponent,
  MiuixCard,
  MiuixDropdownPreference,
  MiuixSmallTitle,
} from "miuix-vue";

import { navigate, type AccentPreference, type ThemePreference } from "../../app/context";
import { useI18n } from "../../app/i18n";
import { AccentMenu, AppIcon } from "../../components/ui";
import styles from "../SettingsView.module.css";
import { useLanguageDropdown, useThemeDropdown } from "./preferenceDropdowns";
import SettingsPageHeader from "./SettingsPageHeader.vue";

const { theme, accent } = defineProps<{
  theme: ThemePreference;
  accent: AccentPreference;
}>();

const emit = defineEmits<{
  themeChange: [theme: ThemePreference];
  accentChange: [accent: AccentPreference];
}>();

const { t } = useI18n();
const { items: themeItems, index: themeIndex, select: selectTheme } = useThemeDropdown(
  () => theme,
  (next) => emit("themeChange", next),
);
const {
  items: languageItems,
  index: languageIndex,
  select: selectLanguage,
} = useLanguageDropdown();
</script>

<template>
  <div class="page">
    <SettingsPageHeader :title="t('Preferences')" />
    <div class="settings-stack">
      <MiuixCard :class="styles.groupCard">
        <MiuixDropdownPreference
          :title="t('Appearance')"
          :items="themeItems"
          :model-value="themeIndex"
          @update:model-value="selectTheme"
        />

        <MiuixBasicComponent :title="t('Theme')">
          <template #end>
            <AccentMenu :model-value="accent" @update:model-value="emit('accentChange', $event)" />
          </template>
        </MiuixBasicComponent>

        <MiuixDropdownPreference
          :title="t('Language')"
          :items="languageItems"
          :model-value="languageIndex"
          @update:model-value="selectLanguage"
        />
      </MiuixCard>

      <div class="miuix-section">
        <MiuixSmallTitle text="Tailscale" />
        <MiuixCard :class="styles.groupCard">
          <MiuixArrowPreference
            :title="t('Terminal Configuration')"
            @click="navigate('settings/preferences/terminal')"
          >
            <template #start>
              <AppIcon name="terminal" :size="20" color="var(--text-secondary)" />
            </template>
          </MiuixArrowPreference>
        </MiuixCard>
      </div>
    </div>
  </div>
</template>
