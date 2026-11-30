<script setup lang="ts">
import { MiuixArrowPreference, MiuixBasicComponent, MiuixCard, MiuixSmallTitle } from "miuix-vue";

import { navigate, type AccentPreference, type ThemePreference } from "../../app/context";
import { useI18n } from "../../app/i18n";
import { AccentMenu, AppIcon, LanguageSelect, ThemeSelect } from "../../components/ui";
import styles from "../SettingsView.module.css";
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
</script>

<template>
  <div class="page">
    <SettingsPageHeader :title="t('Preferences')" />
    <div class="settings-stack">
      <MiuixCard :class="styles.groupCard">
        <MiuixBasicComponent :title="t('Appearance')">
          <template #start>
            <AppIcon name="brightness_auto" :size="20" color="var(--text-secondary)" />
          </template>
          <template #end>
            <div :class="styles.controlEnd">
              <ThemeSelect :model-value="theme" @update:model-value="emit('themeChange', $event)" />
            </div>
          </template>
        </MiuixBasicComponent>

        <MiuixBasicComponent :title="t('Theme')">
          <template #start>
            <AppIcon name="palette" :size="20" color="var(--text-secondary)" />
          </template>
          <template #end>
            <div :class="styles.controlEnd">
              <AccentMenu :model-value="accent" @update:model-value="emit('accentChange', $event)" />
            </div>
          </template>
        </MiuixBasicComponent>

        <MiuixBasicComponent :title="t('Language')">
          <template #start>
            <AppIcon name="language" :size="20" color="var(--text-secondary)" />
          </template>
          <template #end>
            <div :class="styles.controlEnd">
              <LanguageSelect />
            </div>
          </template>
        </MiuixBasicComponent>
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
