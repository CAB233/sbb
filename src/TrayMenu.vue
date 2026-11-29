<script setup lang="ts">
import "miuix-vue/style.css";
import "./styles/globals.css";
import "./styles/shared.css";

import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { MiuixSwitch } from "miuix-vue";

import type { Server } from "./api/config";
import { DaemonApi } from "./api/daemon";
import { useStream } from "./api/stream";
import {
  applyAccent,
  applyTheme,
  loadAccentPreference,
  loadThemePreference,
  watchSystemTheme,
} from "./app/context";
import { useDaemonConnection, useDesktopProfiles, type DesktopHost } from "./app/desktop";
import { dismissError, showError, useCurrentError } from "./app/errorStore";
import { provideI18n } from "./app/i18n";
import TrayGroupsCascade from "./components/tray/TrayGroupsCascade.vue";
import TrayProfilesSubmenu from "./components/tray/TrayProfilesSubmenu.vue";
import {
  alignCascadeToParent,
  GROUPS_SUBMENU,
  HOVER_CLOSE_DELAY,
  PROFILES_SUBMENU,
} from "./components/tray/trayAlign";
import { AppIcon, AppSpinner } from "./components/ui";
import { ServiceStatus_Type } from "./gen/daemon/started_service_pb";
import { watchStoredValues } from "./lib/storage";
import styles from "./TrayMenu.module.css";

const TRAY_LOCAL_SERVER: Server = { id: "tray-local", name: "sing-box", url: "", secret: "" };

const { desktop } = defineProps<{
  desktop: DesktopHost;
}>();

const { t, language } = provideI18n();

const closeMenu = () => desktop.application.closeTrayMenu();

const api = computed(() => new DaemonApi(TRAY_LOCAL_SERVER, language.value, desktop.transport));
const connection = useDaemonConnection(() => desktop);
const serviceStatus = useStream(() => api.value.serviceStatus);
const groups = useStream(() => api.value.groups);
const profilesState = useDesktopProfiles(() => desktop);
const errorMessage = useCurrentError();

const busy = shallowRef(false);
const contentRef = useTemplateRef<HTMLDivElement>("content");

// Level-1 submenu state
const activeKey = shallowRef<string | null>(null);
let closeTimer: number | null = null;

function cancelClose() {
  if (closeTimer !== null) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
}

function openSubmenu(key: string) {
  cancelClose();
  activeKey.value = key;
}

function closeSubmenu() {
  cancelClose();
  activeKey.value = null;
}

function scheduleClose() {
  cancelClose();
  closeTimer = window.setTimeout(closeSubmenu, HOVER_CLOSE_DELAY);
}

const connected = computed(() => connection.value.phase === "connected");
const statusType = computed(
  () => serviceStatus.value.data.status?.status ?? ServiceStatus_Type.IDLE,
);
const started = computed(() => statusType.value === ServiceStatus_Type.STARTED);
const switchOn = computed(
  () =>
    started.value ||
    statusType.value === ServiceStatus_Type.STARTING ||
    statusType.value === ServiceStatus_Type.STOPPING,
);
const transitioning = computed(
  () =>
    statusType.value === ServiceStatus_Type.STARTING ||
    statusType.value === ServiceStatus_Type.STOPPING,
);
const selectableGroups = computed(() =>
  groups.value.data.groups.filter((group) => group.selectable),
);
const running = computed(() => connected.value && started.value);
const selectedProfileName = computed(
  () =>
    profilesState.value.profiles.find((profile) => profile.id === profilesState.value.selectedId)
      ?.name ?? "",
);

watch(
  [started, api],
  ([isStarted, currentApi]) => {
    if (isStarted) {
      currentApi.groups.retryNow();
    }
  },
  { immediate: true },
);

watch([running, selectableGroups], ([isRunning, list]) => {
  if (activeKey.value === GROUPS_SUBMENU && (!isRunning || list.length === 0)) {
    closeSubmenu();
  }
});

watch(
  [activeKey, selectableGroups, profilesState],
  () => {
    if (activeKey.value !== null) {
      alignCascadeToParent(contentRef.value, "1");
    }
  },
  { flush: "post" },
);

function toggleService(value: boolean) {
  busy.value = true;
  (value ? desktop.service.start() : desktop.service.stop())
    .catch(showError)
    .finally(() => {
      api.value.serviceStatus.reconnectNow();
      busy.value = false;
    });
}

function dismissOnBackground(event: MouseEvent) {
  if (event.target === event.currentTarget) {
    closeMenu();
  }
}

function selectProfile(id: string) {
  void desktop.profiles.select(id).then(closeMenu).catch(showError);
}

function onParentKeyDown(event: KeyboardEvent, menuKey: string) {
  if (event.key === "ArrowRight" || event.key === "Enter") {
    event.preventDefault();
    openSubmenu(menuKey);
  }
}

function openMainWindow() {
  desktop.application.showMainWindow();
  closeMenu();
}

let unwatchSystem: (() => void) | null = null;
let unwatchStored: (() => void) | null = null;

function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    if (activeKey.value !== null) {
      closeSubmenu();
    } else {
      closeMenu();
    }
    return;
  }
  if (event.key === "ArrowLeft" && activeKey.value !== null) {
    closeSubmenu();
    return;
  }
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
    return;
  }
  const focusables = [...document.querySelectorAll<HTMLElement>("button:not(:disabled)")];
  if (focusables.length === 0) {
    return;
  }
  const index = focusables.indexOf(document.activeElement as HTMLElement);
  const step = event.key === "ArrowDown" ? 1 : -1;
  focusables[(index + step + focusables.length) % focusables.length].focus();
  event.preventDefault();
}

onMounted(() => {
  const apply = () => {
    applyTheme(loadThemePreference());
    applyAccent(loadAccentPreference());
  };
  apply();
  unwatchSystem = watchSystemTheme(loadThemePreference);
  unwatchStored = watchStoredValues(apply);
  window.addEventListener("keydown", onKeyDown);
});

onBeforeUnmount(() => {
  cancelClose();
  unwatchSystem?.();
  unwatchStored?.();
  window.removeEventListener("keydown", onKeyDown);
});
</script>

<template>
  <div
    :class="styles.viewport"
    role="presentation"
    @mouseleave="scheduleClose"
    @mousedown="dismissOnBackground"
  >
    <div
      ref="content"
      :class="styles.content"
      role="presentation"
      data-tray-content
      @mousedown="dismissOnBackground"
    >
      <div
        :class="styles.panel"
        data-tray-panel
      >
        <div :class="styles.header">
          <span :class="styles.title">sing-box</span>
          <MiuixSwitch
            v-if="connected"
            :model-value="switchOn"
            :aria-label="t('Service')"
            :disabled="busy || transitioning || (!switchOn && profilesState.profiles.length === 0)"
            @update:model-value="toggleService"
          />
          <AppSpinner
            v-else
            :size="16"
          />
        </div>

        <div
          v-if="errorMessage !== null"
          :class="styles.error"
        >
          <span :class="styles.errorText">{{ errorMessage }}</span>
          <button
            type="button"
            :class="styles.errorDismiss"
            :aria-label="t('Ok')"
            @click="dismissError"
          >
            <AppIcon
              name="close"
              :size="14"
            />
          </button>
        </div>

        <div
          v-if="running && selectableGroups.length > 0"
          :class="styles.section"
        >
          <button
            type="button"
            :class="[styles.row, activeKey === GROUPS_SUBMENU && styles.rowActive]"
            aria-haspopup="menu"
            :aria-expanded="activeKey === GROUPS_SUBMENU"
            data-tray-submenu-parent="1"
            :data-tray-submenu-active="activeKey === GROUPS_SUBMENU"
            @mouseenter="openSubmenu(GROUPS_SUBMENU)"
            @click="openSubmenu(GROUPS_SUBMENU)"
            @keydown="onParentKeyDown($event, GROUPS_SUBMENU)"
          >
            <span :class="styles.rowLabel">{{ t("Groups") }}</span>
            <AppIcon
              name="keyboard_arrow_right"
              :size="16"
            />
          </button>
        </div>

        <div :class="styles.section">
          <button
            type="button"
            :class="[styles.row, activeKey === PROFILES_SUBMENU && styles.rowActive]"
            aria-haspopup="menu"
            :aria-expanded="activeKey === PROFILES_SUBMENU"
            data-tray-submenu-parent="1"
            :data-tray-submenu-active="activeKey === PROFILES_SUBMENU"
            @mouseenter="openSubmenu(PROFILES_SUBMENU)"
            @click="openSubmenu(PROFILES_SUBMENU)"
            @keydown="onParentKeyDown($event, PROFILES_SUBMENU)"
          >
            <span :class="styles.rowLabel">{{ t("Profiles") }}</span>
            <span
              v-if="selectedProfileName !== ''"
              :class="styles.rowDetail"
            >
              {{ selectedProfileName }}
            </span>
            <AppIcon
              name="keyboard_arrow_right"
              :size="16"
            />
          </button>
        </div>

        <div :class="styles.section">
          <button
            type="button"
            :class="styles.row"
            @mouseenter="closeSubmenu"
            @click="openMainWindow"
          >
            <span :class="styles.rowIcon">
              <AppIcon
                name="open_in_new"
                :size="16"
              />
            </span>
            <span :class="styles.rowLabel">{{ t("Open") }}</span>
          </button>
          <button
            type="button"
            :class="styles.row"
            @mouseenter="closeSubmenu"
            @click="desktop.application.quit()"
          >
            <span :class="styles.rowIcon">
              <AppIcon
                name="power_settings_new"
                :size="16"
              />
            </span>
            <span :class="styles.rowLabel">{{ t("Quit") }}</span>
          </button>
        </div>
      </div>

      <!-- Level-1 Profiles Submenu -->
      <TrayProfilesSubmenu
        v-if="activeKey === PROFILES_SUBMENU"
        :profiles="profilesState.profiles"
        :selected-id="profilesState.selectedId"
        @select="selectProfile"
        @mouseenter="cancelClose"
        @mouseleave="scheduleClose"
      />

      <!-- Level-1 + Level-2 Groups Cascade -->
      <TrayGroupsCascade
        v-else-if="activeKey === GROUPS_SUBMENU"
        :groups="selectableGroups"
        :api="api"
        @mouseenter="cancelClose"
        @mouseleave="scheduleClose"
      />
    </div>
  </div>
</template>
