<script setup lang="ts">
import { shallowRef, useTemplateRef, watch } from "vue";

import { serverDisplayName, type Server, type ServersState } from "../../api/config";
import type { ServerInfo } from "../../api/daemon";
import { navigate } from "../../app/context";
import { useDismiss } from "../../app/hooks";
import { useI18n } from "../../app/i18n";
import { stepNavDestination, useWheelNavigation, type NavStep } from "../../app/navGestures";
import type { NavDestination, Route } from "../../app/router";
import styles from "../../App.module.css";
import { AppIcon, StateDot } from "../ui";
import { TaildropNavBadge } from "../../views/TaildropView";

const {
  isDesktop,
  serverInfo,
  navDestinations,
  route,
  serversState,
  activeWebServer,
  reachable,
  started,
  uptimeText,
  uptimeTitle,
} = defineProps<{
  isDesktop: boolean;
  serverInfo: ServerInfo | null;
  navDestinations: NavDestination[];
  route: Route;
  serversState: ServersState;
  activeWebServer: Server | null;
  reachable: boolean;
  started: boolean;
  uptimeText: string | null;
  uptimeTitle: string;
}>();

const emit = defineEmits<{
  selectServer: [id: string];
  manageServers: [];
}>();

const { t } = useI18n();
const serverPickerOpen = shallowRef(false);
const sidebarRef = useTemplateRef<HTMLElement>("sidebar");
const serverPickerRef = useTemplateRef<HTMLDivElement>("serverPicker");

useDismiss(serverPickerRef, serverPickerOpen, () => {
  serverPickerOpen.value = false;
});

function onWheelStep(step: NavStep) {
  const next = stepNavDestination(navDestinations, step);
  if (next) {
    navigate(next.page);
  }
}

useWheelNavigation(sidebarRef, {
  enabled: () => !serverPickerOpen.value && navDestinations.length > 1,
  onStep: onWheelStep,
});

watch(
  () => route,
  () => {
    serverPickerOpen.value = false;
  },
);

function onSelectServer(id: string) {
  serverPickerOpen.value = false;
  emit("selectServer", id);
}

function onManageServers() {
  serverPickerOpen.value = false;
  emit("manageServers");
}
</script>

<template>
  <nav
    ref="sidebar"
    :class="[styles.sidebar, !isDesktop && styles.webSidebar]"
  >
    <div
      v-if="isDesktop"
      :class="styles.sidebarTitlebar"
    />
    <div :class="styles.sidebarBrand">
      sing-box
      <span
        v-if="serverInfo"
        :class="styles.sidebarBrandVersion"
      >
        {{ serverInfo.version }}
      </span>
    </div>

    <button
      v-for="item in navDestinations"
      :key="item.page"
      type="button"
      :class="[styles.navItem, item.active && styles.active]"
      @click="navigate(item.page)"
    >
      <AppIcon
        :icon="item.icon"
        :size="18"
        :weight="item.active ? 'medium' : 'regular'"
      />
      <span :class="styles.navItemLabel">{{ item.label }}</span>
      <TaildropNavBadge v-if="item.showTaildropBadge" />
    </button>

    <div
      v-if="!isDesktop && activeWebServer !== null"
      ref="serverPicker"
      :class="styles.serverPicker"
    >
      <button
        type="button"
        :class="styles.serverPickerButton"
        :aria-expanded="serverPickerOpen"
        @click="serverPickerOpen = !serverPickerOpen"
      >
        <span :class="styles.serverPickerText">
          <span :class="styles.serverPickerLine">
            <StateDot
              :tone="reachable ? 'good' : undefined"
              :class="styles.serverDot"
            />
            <span :class="styles.serverName">{{ serverDisplayName(activeWebServer) }}</span>
          </span>
          <span
            v-if="started && uptimeText !== null"
            :class="styles.serverUptime"
            :title="uptimeTitle"
          >
            <AppIcon
              name="power_settings_new"
              :size="10"
            />
            {{ uptimeText }}
          </span>
        </span>
        <AppIcon
          name="unfold_more"
          :size="14"
        />
      </button>

      <div
        v-if="serverPickerOpen"
        class="menu open-up"
      >
        <button
          v-for="server in serversState.servers"
          :key="server.id"
          type="button"
          class="menu-item"
          :class="{ selected: server.id === serversState.activeId }"
          @click="onSelectServer(server.id)"
        >
          <span class="menu-check">
            <AppIcon
              v-if="server.id === serversState.activeId"
              name="check"
              :size="13"
            />
          </span>
          {{ serverDisplayName(server) }}
        </button>
        <div class="menu-divider" />
        <button
          type="button"
          class="menu-item"
          @click="onManageServers"
        >
          <span class="menu-check">
            <AppIcon
              name="settings"
              :size="13"
            />
          </span>
          {{ t("Manage servers...") }}
        </button>
      </div>
    </div>
  </nav>
</template>
