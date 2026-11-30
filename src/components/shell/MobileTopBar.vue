<script setup lang="ts">
import { shallowRef, watch } from "vue";

import { serverDisplayName, type Server, type ServersState } from "../../api/config";
import type { ServerInfo } from "../../api/daemon";
import { useI18n } from "../../app/i18n";
import type { Route } from "../../app/router";
import styles from "../../App.module.css";
import { AppBottomSheet, AppButton, AppIcon, StateDot } from "../ui";

defineOptions({ inheritAttrs: false });

const {
  serverInfo,
  route,
  serversState,
  activeServer,
  reachable,
  started,
  uptimeText,
  uptimeTitle,
} = defineProps<{
  serverInfo: ServerInfo | null;
  route: Route;
  serversState: ServersState;
  activeServer: Server | null;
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
const sheetOpen = shallowRef(false);

watch(
  () => route,
  () => {
    sheetOpen.value = false;
  },
);

function onSelectServer(id: string) {
  sheetOpen.value = false;
  emit("selectServer", id);
}

function onManageServers() {
  sheetOpen.value = false;
  emit("manageServers");
}
</script>

<template>
  <header :class="styles.mobileTopbar">
    <div :class="styles.mobileTopbarBrand">
      <span>sing-box</span>
      <span
        v-if="serverInfo"
        :class="styles.mobileTopbarVersion"
      >
        {{ serverInfo.version }}
      </span>
    </div>
    <button
      v-if="activeServer !== null"
      type="button"
      :class="styles.mobileServerPill"
      :aria-expanded="sheetOpen"
      :aria-label="t('Servers')"
      @click="sheetOpen = true"
    >
      <StateDot
        :tone="reachable ? 'good' : undefined"
        :class="styles.serverSheetDot"
      />
      <span :class="styles.mobileServerPillName">
        {{ serverDisplayName(activeServer) }}
      </span>
      <AppIcon
        name="unfold_more"
        :size="14"
      />
    </button>
  </header>

  <AppBottomSheet
    v-model="sheetOpen"
    :title="t('Servers')"
  >
    <div :class="styles.serverSheetBody">
      <div
        v-if="started && uptimeText !== null"
        :class="styles.serverSheetUptime"
        :title="uptimeTitle"
      >
        <AppIcon
          name="power_settings_new"
          :size="14"
        />
        <span :class="styles.serverSheetUptimeLabel">{{ t("Uptime") }}</span>
        <span :class="styles.serverSheetUptimeValue">{{ uptimeText }}</span>
      </div>

      <div :class="styles.serverSheetList">
        <button
          v-for="server in serversState.servers"
          :key="server.id"
          type="button"
          :class="[
            styles.serverSheetRow,
            server.id === serversState.activeId && styles.serverSheetRowActive,
          ]"
          @click="onSelectServer(server.id)"
        >
          <span :class="styles.serverSheetLeading">
            <StateDot
              v-if="server.id === serversState.activeId"
              :tone="reachable ? 'good' : undefined"
              :class="styles.serverSheetDot"
            />
            <AppIcon
              v-else
              name="dns"
              :size="16"
            />
          </span>
          <span :class="styles.serverSheetInfo">
            <span :class="styles.serverSheetName">{{ serverDisplayName(server) }}</span>
            <span
              v-if="server.url !== ''"
              :class="styles.serverSheetUrl"
            >
              {{ server.url }}
            </span>
          </span>
          <AppIcon
            v-if="server.id === serversState.activeId"
            name="check"
            :size="16"
            :class="styles.serverSheetCheck"
          />
        </button>
      </div>

      <AppButton
        :class="styles.serverSheetManage"
        @click="onManageServers"
      >
        <AppIcon
          name="settings"
          :size="16"
        />
        {{ t("Manage servers...") }}
      </AppButton>
    </div>
  </AppBottomSheet>
</template>
