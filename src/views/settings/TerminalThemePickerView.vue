<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { MiuixBasicComponent, MiuixCard } from "miuix-vue";

import { navigate } from "../../app/context";
import { useI18n } from "../../app/i18n";
import { AppIcon, AppSpinner, SearchInput } from "../../components/ui";
import { loadTerminalConfig, saveTerminalConfig } from "../../lib/tailscaleSSH";
import type { Scheme, TerminalThemeEntry } from "../../lib/terminalTheme";
import styles from "../SettingsView.module.css";
import SettingsPageHeader from "./SettingsPageHeader.vue";

const props = defineProps<{
  scheme: Scheme;
}>();

const { t } = useI18n();
const query = ref("");
const themes = ref<TerminalThemeEntry[] | null>(null);

const current = computed(() => {
  const config = loadTerminalConfig();
  return props.scheme === "dark" ? config.darkThemeName : config.lightThemeName;
});

watch(
  () => props.scheme,
  (scheme, _prev, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    themes.value = null;
    void import("../../lib/terminalThemes").then((module) => {
      if (active) {
        themes.value = module.TERMINAL_THEMES.filter(
          (entry) => entry.isDark === (scheme === "dark"),
        );
      }
    });
  },
  { immediate: true },
);

const filtered = computed(() => {
  if (themes.value === null) {
    return [];
  }
  const needle = query.value.trim().toLowerCase();
  return needle === ""
    ? themes.value
    : themes.value.filter((entry) => entry.name.toLowerCase().includes(needle));
});

function select(name: string) {
  const latest = loadTerminalConfig();
  saveTerminalConfig(
    props.scheme === "dark"
      ? { ...latest, darkThemeName: name }
      : { ...latest, lightThemeName: name },
  );
  navigate("settings/preferences/terminal");
}
</script>

<template>
  <div class="page">
    <SettingsPageHeader
      :title="scheme === 'dark' ? t('Dark') : t('Light')"
      back="settings/preferences/terminal"
      :back-label="t('Terminal Configuration')"
    />

    <div class="settings-stack">
      <SearchInput v-model="query" :placeholder="t('Search themes')" />

      <div v-if="themes === null" :class="styles.themePickerLoading">
        <AppSpinner />
      </div>

      <MiuixCard v-else :class="styles.groupCard">
        <MiuixBasicComponent
          v-for="entry in filtered"
          :key="entry.name"
          :title="entry.name"
          clickable
          @click="select(entry.name)"
        >
          <template #start>
            <span
              :class="styles.themePreview"
              :style="{ background: entry.theme.background, color: entry.theme.foreground }"
            >
              <span :class="styles.themePreviewLine">
                <span :style="{ color: entry.theme.green ?? entry.theme.foreground }">➜</span>
                {{ " " }}
                <span :style="{ color: entry.theme.cyan ?? entry.theme.foreground }">
                  ~/project
                </span>
                {{ " " }}
                <span :style="{ color: entry.theme.blue ?? entry.theme.foreground }">git:(</span>
                <span :style="{ color: entry.theme.red ?? entry.theme.foreground }">main</span>
                <span :style="{ color: entry.theme.blue ?? entry.theme.foreground }">)</span>
              </span>
              <span :class="styles.themePreviewLine">
                <span :style="{ color: entry.theme.yellow ?? entry.theme.foreground }">$</span>
                {{ " " }}
                <span>npm</span>
                {{ " " }}
                <span :style="{ color: entry.theme.magenta ?? entry.theme.foreground }">run</span>
                {{ " " }}
                <span :style="{ color: entry.theme.green ?? entry.theme.foreground }">build</span>
              </span>
            </span>
          </template>
          <template v-if="entry.name === current" #end>
            <AppIcon name="check" :size="18" color="var(--m-color-primary)" />
          </template>
        </MiuixBasicComponent>
      </MiuixCard>
    </div>
  </div>
</template>
