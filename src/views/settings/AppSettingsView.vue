<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watch } from "vue";
import {
  MiuixArrowPreference,
  MiuixBasicComponent,
  MiuixCard,
  MiuixDropdownPreference,
  MiuixSmallTitle,
  MiuixSwitchPreference,
} from "miuix-vue";

import { formatBytes } from "../../api/format";
import { navigate, type AccentPreference, type ThemePreference } from "../../app/context";
import { useDesktopHost, type DesktopSettingsState } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AccentMenu, AppIcon, AppSpinner } from "../../components/ui";
import styles from "../SettingsView.module.css";
import { useLanguageDropdown, useThemeDropdown } from "./preferenceDropdowns";
import SettingsPageHeader from "./SettingsPageHeader.vue";
import UpdateSettingsSection from "./UpdateSettingsSection.vue";

const { theme, accent } = defineProps<{
  theme: ThemePreference;
  accent: AccentPreference;
}>();

const emit = defineEmits<{
  themeChange: [theme: ThemePreference];
  accentChange: [accent: AccentPreference];
}>();

const { t } = useI18n();
const host = useDesktopHost();
const { items: themeItems, index: themeIndex, select: selectTheme } = useThemeDropdown(
  () => theme,
  (next) => emit("themeChange", next),
);
const {
  items: languageItems,
  index: languageIndex,
  select: selectLanguage,
} = useLanguageDropdown();

const settings = shallowRef<DesktopSettingsState | null>(null);
const cacheSize = shallowRef<number | null>(null);
const clearing = shallowRef(false);
const savingOpenAtLogin = shallowRef(false);

let unmounted = false;
onBeforeUnmount(() => {
  unmounted = true;
});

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
        if (!stale && !unmounted) {
          settings.value = value;
        }
      })
      .catch((error: unknown) => {
        if (!stale && !unmounted) {
          showError(error);
        }
      });
    currentHost.settings
      .cacheSize()
      .then((value) => {
        if (!stale && !unmounted) {
          cacheSize.value = value;
        }
      })
      .catch((error: unknown) => {
        if (!stale && !unmounted) {
          showError(error);
        }
      });
  },
  { immediate: true },
);

function refreshOpenAtLogin(currentHost: NonNullable<typeof host.value>) {
  return currentHost.settings.get().then(({ openAtLogin }) => {
    if (!unmounted && host.value === currentHost && settings.value !== null) {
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
    .then(() => refreshOpenAtLogin(currentHost))
    .catch((error: unknown) => {
      if (unmounted || host.value !== currentHost) {
        return undefined;
      }
      showError(error);
      return refreshOpenAtLogin(currentHost).catch((refreshError: unknown) => {
        if (!unmounted && host.value === currentHost) {
          showError(refreshError);
        }
      });
    })
    .finally(() => {
      if (!unmounted && host.value === currentHost) {
        savingOpenAtLogin.value = false;
      }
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
      if (!unmounted && host.value === currentHost) {
        cacheSize.value = size;
      }
    })
    .catch((error: unknown) => {
      if (!unmounted && host.value === currentHost) {
        showError(error);
      }
    })
    .finally(() => {
      if (!unmounted && host.value === currentHost) {
        clearing.value = false;
      }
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
        <MiuixCard :class="styles.groupCard">
          <MiuixDropdownPreference
            :title="t('Language')"
            :items="languageItems"
            :model-value="languageIndex"
            @update:model-value="selectLanguage"
          />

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
                <AppIcon name="terminal" :size="20" color="var(--text-secondary)" />
              </template>
            </MiuixArrowPreference>
          </MiuixCard>
        </div>
      </template>
    </div>
  </div>
</template>
