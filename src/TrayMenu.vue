<script setup lang="ts">
import "miuix-vue/style.css";
import "./styles/globals.css";
import "./styles/shared.css";

import { computed, onBeforeUnmount, onMounted, onUpdated, ref, watch } from "vue";
import { MiuixSwitch } from "miuix-vue";

import type { Server } from "./api/config";
import { DaemonApi } from "./api/daemon";
import { urlTestDelayTone } from "./api/format";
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
import { AppIcon, AppSpinner } from "./components/ui";
import { ServiceStatus_Type, type Group } from "./gen/daemon/started_service_pb";
import { watchStoredValues } from "./lib/storage";
import styles from "./TrayMenu.module.css";

const TRAY_LOCAL_SERVER: Server = { id: "tray-local", name: "sing-box", url: "", secret: "" };
const HOVER_CLOSE_DELAY = 180;
const GROUPS_SUBMENU = "\0groups";
const PROFILES_SUBMENU = "\0profiles";

function numericStyleValue(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function alignCascadeToParent(root: HTMLElement | null, level: string) {
  if (root === null) {
    return;
  }
  const parent = root.querySelector<HTMLElement>(
    `[data-tray-submenu-parent="${level}"][data-tray-submenu-active="true"]`,
  );
  const cascade = root.querySelector<HTMLElement>(`[data-tray-cascade-level="${level}"]`);
  if (parent === null || cascade === null) {
    return;
  }
  cascade.style.transform = "";
  const content = root.closest<HTMLElement>("[data-tray-content]");
  if (content === null) {
    return;
  }
  const contentBounds = content.getBoundingClientRect();
  const contentStyle = getComputedStyle(content);
  const minimumTop = contentBounds.top + numericStyleValue(contentStyle.paddingTop);
  const maximumBottom = contentBounds.bottom - numericStyleValue(contentStyle.paddingBottom);
  const cascadeBounds = cascade.getBoundingClientRect();
  const maximumTop = Math.max(minimumTop, maximumBottom - cascadeBounds.height);
  const targetTop = Math.min(
    Math.max(parent.getBoundingClientRect().top, minimumTop),
    maximumTop,
  );
  cascade.style.transform = `translateY(${Math.round(targetTop - cascadeBounds.top)}px)`;
}

const props = defineProps<{
  desktop: DesktopHost;
}>();

const { t, language } = provideI18n();

const closeMenu = () => props.desktop.application.closeTrayMenu();

const api = computed(
  () => new DaemonApi(TRAY_LOCAL_SERVER, language.value, props.desktop.transport),
);
const connection = useDaemonConnection(() => props.desktop);
const serviceStatus = useStream(() => api.value.serviceStatus);
const groups = useStream(() => api.value.groups);
const profilesState = useDesktopProfiles(() => props.desktop);
const errorMessage = useCurrentError();

const busy = ref(false);
const testingAll = ref(false);
const testingGroupTag = ref<string | null>(null);
const contentRef = ref<HTMLDivElement | null>(null);
const cascadeRef = ref<HTMLDivElement | null>(null);

// Level-1 submenu state
const activeKey = ref<string | null>(null);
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
  closeGroup();
}

function scheduleClose() {
  cancelClose();
  closeTimer = window.setTimeout(closeSubmenu, HOVER_CLOSE_DELAY);
}

// Level-2 groups node cascade state
const activeGroupTag = ref<string | null>(null);
let groupCloseTimer: number | null = null;

function cancelGroupClose() {
  if (groupCloseTimer !== null) {
    clearTimeout(groupCloseTimer);
    groupCloseTimer = null;
  }
}

function openGroup(tag: string) {
  cancelGroupClose();
  activeGroupTag.value = tag;
}

function closeGroup() {
  cancelGroupClose();
  activeGroupTag.value = null;
}

function scheduleGroupClose() {
  cancelGroupClose();
  groupCloseTimer = window.setTimeout(closeGroup, HOVER_CLOSE_DELAY);
}

watch(activeKey, (next) => {
  if (next !== GROUPS_SUBMENU) {
    closeGroup();
  }
});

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
const activeGroup = computed<Group | null>(
  () => selectableGroups.value.find((group) => group.tag === activeGroupTag.value) ?? null,
);
const largestGroup = computed<Group | null>(() =>
  selectableGroups.value.reduce<Group | null>(
    (largest, group) =>
      largest === null || group.items.length > largest.items.length ? group : largest,
    null,
  ),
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

function syncCascadeAlignment() {
  alignCascadeToParent(contentRef.value, "1");
  alignCascadeToParent(cascadeRef.value, "2");
}

onUpdated(syncCascadeAlignment);
watch([activeKey, activeGroupTag, selectableGroups, profilesState], syncCascadeAlignment, {
  flush: "post",
});

function toggleService(value: boolean) {
  busy.value = true;
  (value ? props.desktop.service.start() : props.desktop.service.stop())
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
  void props.desktop.profiles.select(id).then(closeMenu).catch(showError);
}

function runUrlTestAll() {
  testingAll.value = true;
  void Promise.all(selectableGroups.value.map((group) => api.value.urlTest(group.tag)))
    .catch(showError)
    .finally(() => {
      testingAll.value = false;
    });
}

function closeAllConnections() {
  void api.value.closeAllConnections().catch(showError);
}

function runGroupUrlTest(tag: string) {
  testingGroupTag.value = tag;
  void api.value
    .urlTest(tag)
    .catch(showError)
    .finally(() => {
      if (testingGroupTag.value === tag) {
        testingGroupTag.value = null;
      }
    });
}

function selectOutbound(group: Group, tag: string) {
  if (tag === group.selected) {
    return;
  }
  void api.value.selectOutbound(group.tag, tag).catch(showError);
}

function onParentKeyDown(event: KeyboardEvent, menuKey: string) {
  if (event.key === "ArrowRight" || event.key === "Enter") {
    event.preventDefault();
    openSubmenu(menuKey);
  }
}

function onGroupParentKeyDown(event: KeyboardEvent, tag: string) {
  if (event.key === "ArrowRight" || event.key === "Enter") {
    event.preventDefault();
    openGroup(tag);
  }
}

function onNodeRowKeyDown(event: KeyboardEvent) {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    event.stopPropagation();
    closeGroup();
  }
}

function delayToneClass(delay: number): string {
  const tone = urlTestDelayTone(delay);
  return styles[tone] ?? "";
}

function openMainWindow() {
  props.desktop.application.showMainWindow();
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
  syncCascadeAlignment();
});

onBeforeUnmount(() => {
  cancelClose();
  cancelGroupClose();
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
      ref="contentRef"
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
      <div
        v-if="activeKey === PROFILES_SUBMENU"
        :class="styles.submenu"
        data-tray-cascade-level="1"
        @mouseenter="cancelClose"
        @mouseleave="scheduleClose"
      >
        <div
          v-if="profilesState.profiles.length === 0"
          :class="styles.emptyRow"
        >
          {{ t("Empty profiles") }}
        </div>
        <div
          v-else
          :class="styles.submenuList"
        >
          <button
            v-for="profile in profilesState.profiles"
            :key="profile.id"
            type="button"
            :class="styles.row"
            @click="selectProfile(profile.id)"
          >
            <span :class="styles.rowIcon">
              <AppIcon
                v-if="profile.id === profilesState.selectedId"
                name="check"
                :size="16"
              />
            </span>
            <span :class="styles.rowLabel">{{ profile.name }}</span>
          </button>
        </div>
      </div>

      <!-- Level-1 + Level-2 Groups Cascade -->
      <div
        v-else-if="activeKey === GROUPS_SUBMENU"
        ref="cascadeRef"
        :class="styles.cascade"
        data-tray-cascade-level="1"
        @mouseenter="cancelClose"
        @mouseleave="scheduleClose"
      >
        <div :class="styles.submenu">
          <button
            type="button"
            :class="styles.row"
            :disabled="testingAll"
            @mouseenter="closeGroup"
            @click="runUrlTestAll"
          >
            <span :class="styles.rowIcon">
              <AppSpinner
                v-if="testingAll"
                :size="14"
              />
              <AppIcon
                v-else
                name="speed"
                :size="16"
              />
            </span>
            <span :class="styles.rowLabel">{{ t("URLTest All") }}</span>
          </button>
          <button
            type="button"
            :class="styles.row"
            @mouseenter="closeGroup"
            @click="closeAllConnections"
          >
            <span :class="styles.rowIcon">
              <AppIcon
                name="close"
                :size="16"
              />
            </span>
            <span :class="styles.rowLabel">{{ t("Close All Connections") }}</span>
          </button>
          <div :class="styles.section">
            <button
              v-for="group in selectableGroups"
              :key="group.tag"
              type="button"
              :class="[styles.row, activeGroupTag === group.tag && styles.rowActive]"
              aria-haspopup="menu"
              :aria-expanded="activeGroupTag === group.tag"
              data-tray-submenu-parent="2"
              :data-tray-submenu-active="activeGroupTag === group.tag"
              @mouseenter="openGroup(group.tag)"
              @click="openGroup(group.tag)"
              @keydown="onGroupParentKeyDown($event, group.tag)"
            >
              <span :class="styles.rowLabel">{{ group.tag }}</span>
              <span
                v-if="group.selected !== ''"
                :class="styles.rowDetail"
              >
                {{ group.selected }}
              </span>
              <AppIcon
                name="keyboard_arrow_right"
                :size="16"
              />
            </button>
          </div>
        </div>

        <div
          :class="[styles.nodeSlot, activeGroup === null && styles.nodeSlotInactive]"
          @mouseenter="cancelGroupClose"
          @mouseleave="scheduleGroupClose"
        >
          <div
            v-if="largestGroup !== null"
            :class="[styles.submenu, styles.submenuPlaceholder]"
            aria-hidden="true"
          >
            <div :class="styles.row">
              <span :class="styles.rowIcon" />
              <span :class="styles.rowLabel">URLTest</span>
            </div>
            <div :class="styles.submenuList">
              <div
                v-for="item in largestGroup.items"
                :key="item.tag"
                :class="styles.row"
              >
                <span :class="styles.rowIcon" />
                <span :class="styles.rowLabel">{{ item.tag }}</span>
                <span
                  v-if="item.urlTestDelay > 0"
                  :class="styles.delay"
                >
                  {{ item.urlTestDelay }}ms
                </span>
              </div>
            </div>
          </div>

          <div
            v-if="activeGroup !== null"
            :class="styles.submenu"
            data-tray-cascade-level="2"
          >
            <button
              type="button"
              :class="styles.row"
              :disabled="testingGroupTag === activeGroup.tag"
              @click="runGroupUrlTest(activeGroup.tag)"
              @keydown="onNodeRowKeyDown"
            >
              <span :class="styles.rowIcon">
                <AppSpinner
                  v-if="testingGroupTag === activeGroup.tag"
                  :size="14"
                />
                <AppIcon
                  v-else
                  name="speed"
                  :size="16"
                />
              </span>
              <span :class="styles.rowLabel">{{ t("URLTest") }}</span>
            </button>
            <div :class="styles.submenuList">
              <button
                v-for="item in activeGroup.items"
                :key="item.tag"
                type="button"
                :class="styles.row"
                @click="selectOutbound(activeGroup, item.tag)"
                @keydown="onNodeRowKeyDown"
              >
                <span :class="styles.rowIcon">
                  <AppIcon
                    v-if="item.tag === activeGroup.selected"
                    name="check"
                    :size="16"
                  />
                </span>
                <span :class="styles.rowLabel">{{ item.tag }}</span>
                <span
                  v-if="item.urlTestDelay > 0"
                  :class="[styles.delay, delayToneClass(item.urlTestDelay)]"
                >
                  {{ item.urlTestDelay }}ms
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
