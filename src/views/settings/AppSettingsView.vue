<script setup lang="ts">
import { ref, watch } from "vue";
import {
  MiuixArrowPreference,
  MiuixBasicComponent,
  MiuixCard,
  MiuixSmallTitle,
  MiuixSwitchPreference,
} from "miuix-vue";

import { formatBytes } from "../../api/format";
import { navigate, type AccentPreference, type ThemePreference } from "../../app/context";
import { useDesktopHost, type DesktopSettingsState } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import {
  AccentMenu,
  AppIcon,
  AppSpinner,
  LanguageSelect,
  ThemeSelect,
} from "../../components/ui";
import styles from "../SettingsView.module.css";
import SettingsPageHeader from "./SettingsPageHeader.vue";
import UpdateSettingsSection from "./UpdateSettingsSection.vue";

defineProps<{
  theme: ThemePreference;
  accent: AccentPreference;
}>();

const emit = defineEmits<{
  themeChange: [theme: ThemePreference];
  accentChange: [accent: AccentPreference];
}>();

const { t } = useI18n();
const host = useDesktopHost();

const settings = ref<DesktopSettingsState | null>(null);
const cacheSize = ref<number | null>(null);
const clearing = ref(false);
const savingOpenAtLogin = ref(false);

watch(
  host,
  (currentHost, _prev, onCleanup) => {
    settings.value = null;
    cacheSize.value = null;
    if (currentHost === null) {
      return;
    }
    let stale = false;
    onCleanup(() => {
      stale = true;
    });
    currentHost.settings
      .get()
      .then((value) => {
        if (!stale) {
          settings.value = value;
        }
      })
      .catch(showError);
    currentHost.settings
      .cacheSize()
      .then((value) => {
        if (!stale) {
          cacheSize.value = value;
        }
      })
      .catch(showError);
  },
  { immediate: true },
);

function refreshOpenAtLogin() {
  const currentHost = host.value;
  if (currentHost === null) {
    return Promise.resolve();
  }
  return currentHost.settings.get().then(({ openAtLogin }) => {
    if (settings.value !== null) {
      settings.value = { ...settings.value, openAtLogin };
    }
  });
}

function toggleOpenAtLogin(value: boolean) {
  const currentHost = host.value;
  if (currentHost === null || settings.value === null) {
    return;
  }
  settings.value = { ...settings.value, openAtLogin: value };
  savingOpenAtLogin.value = true;
  currentHost.settings
    .setOpenAtLogin(value)
    .then(refreshOpenAtLogin)
    .catch((error) => {
      showError(error);
      return refreshOpenAtLogin().catch(showError);
    })
    .finally(() => {
      savingOpenAtLogin.value = false;
    });
}

function toggleTrayEnabled(value: boolean) {
  const currentHost = host.value;
  if (currentHost === null || settings.value === null) {
    return;
  }
  settings.value = { ...settings.value, trayEnabled: value };
  currentHost.settings.setTrayEnabled(value).catch(showError);
}

function toggleTrayInBackground(value: boolean) {
  const currentHost = host.value;
  if (currentHost === null || settings.value === null) {
    return;
  }
  settings.value = { ...settings.value, trayInBackground: value };
  currentHost.settings.setTrayInBackground(value).catch(showError);
}

function clearCache() {
  const currentHost = host.value;
  if (currentHost === null) {
    return;
  }
  clearing.value = true;
  currentHost.settings
    .clearCache()
    .then(() => currentHost.settings.cacheSize())
    .then((size) => {
      cacheSize.value = size;
    })
    .catch(showError)
    .finally(() => {
      clearing.value = false;
    });
}
</script>

<template>
  <div v-if="host !== null" class="page">
    <SettingsPageHeader :title="t('App')" />
    <div class="settings-stack">
      <div v-if="settings === null" :class="styles.dialogLoading">
        <AppSpinner />
      </div>

      <template v-else>
        <MiuixCard :class="[styles.groupCard, styles.overflowVisible]">
          <MiuixBasicComponent :title="t('Language')">
            <template #end>
              <div :class="styles.controlEnd">
                <LanguageSelect />
              </div>
            </template>
          </MiuixBasicComponent>

          <MiuixBasicComponent :title="t('Appearance')">
            <template #end>
              <div :class="styles.controlEnd">
                <ThemeSelect :model-value="theme" @change="emit('themeChange', $event)" />
              </div>
            </template>
          </MiuixBasicComponent>

          <MiuixBasicComponent :title="t('Theme')">
            <template #end>
              <div :class="styles.controlEnd">
                <AccentMenu :model-value="accent" @change="emit('accentChange', $event)" />
              </div>
            </template>
          </MiuixBasicComponent>

          <MiuixSwitchPreference
            :title="t('Start At Login')"
            :model-value="settings.openAtLogin"
            :disabled="savingOpenAtLogin"
            @update:model-value="toggleOpenAtLogin"
          />

          <MiuixSwitchPreference
            :title="t('Enable Tray')"
            :model-value="settings.trayEnabled"
            @update:model-value="toggleTrayEnabled"
          />

          <MiuixSwitchPreference
            v-if="settings.trayEnabled"
            :title="t('Keep Tray in Background')"
            :model-value="settings.trayInBackground"
            @update:model-value="toggleTrayInBackground"
          />

          <MiuixBasicComponent :title="t('Cache Size')">
            <template #end>
              <AppSpinner v-if="cacheSize === null" :size="16" />
              <span v-else :class="styles.rowDetail">{{ formatBytes(cacheSize) }}</span>
            </template>
          </MiuixBasicComponent>

          <MiuixBasicComponent
            v-if="cacheSize !== null && cacheSize > 0"
            :title="t('Clear Cache')"
            title-color="var(--danger)"
            :disabled="clearing"
            clickable
            @click="clearCache"
          >
            <template v-if="clearing" #end>
              <AppSpinner :size="16" />
            </template>
          </MiuixBasicComponent>
        </MiuixCard>

        <UpdateSettingsSection :host="host" />

        <div class="miuix-section">
          <MiuixSmallTitle text="Tailscale" />
          <MiuixCard :class="styles.groupCard">
            <MiuixArrowPreference
              :title="t('Terminal Configuration')"
              @click="navigate('settings/preferences/terminal')"
            >
              <template #start>
                <AppIcon name="terminal" :size="18" />
              </template>
            </MiuixArrowPreference>
          </MiuixCard>
        </div>
      </template>
    </div>
  </div>
</template>
