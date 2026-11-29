<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { MiuixCard } from "miuix-vue";

import { navigate } from "../../app/context";
import { useTerminalConfig } from "../../app/hooks";
import { useI18n } from "../../app/i18n";
import { AppIcon, AppSpinner, SearchInput } from "../../components/ui";
import { saveTerminalConfig } from "../../lib/tailscaleSSH";
import type { Scheme, TerminalThemeEntry } from "../../lib/terminalTheme";
import styles from "../SettingsView.module.css";
import SettingsPageHeader from "./SettingsPageHeader.vue";

const { scheme } = defineProps<{
  scheme: Scheme;
}>();

const { t } = useI18n();
const config = useTerminalConfig();
const query = shallowRef("");
const themes = shallowRef<readonly TerminalThemeEntry[] | null>(null);

const current = computed(() =>
  scheme === "dark" ? config.value.darkThemeName : config.value.lightThemeName,
);

watch(
  () => scheme,
  (nextScheme, _prev, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    themes.value = null;
    void import("../../lib/terminalThemes").then((module) => {
      if (active) {
        themes.value = module.TERMINAL_THEMES.filter(
          (entry) => entry.isDark === (nextScheme === "dark"),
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
  saveTerminalConfig(
    scheme === "dark"
      ? { ...config.value, darkThemeName: name }
      : { ...config.value, lightThemeName: name },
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
        <button
          v-for="entry in filtered"
          :key="entry.name"
          v-memo="[entry, entry.name === current]"
          type="button"
          class="m-basic-component m-basic-component--clickable theme-row"
          @click="select(entry.name)"
        >
          <span class="m-basic-component__row">
            <span class="m-basic-component__start">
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
            </span>
            <span class="m-basic-component__center">
              <span class="m-text m-text--headline1 theme-row-title">{{ entry.name }}</span>
            </span>
            <span v-if="entry.name === current" class="m-basic-component__end">
              <AppIcon name="check" :size="18" color="var(--m-color-primary)" />
            </span>
          </span>
        </button>
      </MiuixCard>
    </div>
  </div>
</template>

<style scoped>
.theme-row {
  font: inherit;
  color: inherit;
  text-align: start;
  appearance: none;
  background: transparent;
  border: 0;
}

.theme-row-title {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: var(--weight-medium);
  color: var(--m-color-on-background, var(--text));
  white-space: nowrap;
}
</style>
