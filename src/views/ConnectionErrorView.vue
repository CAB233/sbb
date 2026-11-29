<script setup lang="ts">
import { computed, ref } from "vue";

import {
  removeServer,
  serverDisplayName,
  upsertServer,
  type Server,
  type ServersState,
} from "../api/config";
import { useDiagnosedConnectError } from "../app/connectError";
import { useI18n } from "../app/i18n";
import { AppButton, AppIcon, AppSpinner, Brand } from "../components/ui";
import { ServerDialog } from "./SettingsView";
import styles from "./ConnectionErrorView.module.css";

const props = defineProps<{
  server: Server;
  error: string;
  reconnecting: boolean;
  serversState: ServersState;
}>();

const emit = defineEmits<{
  retry: [];
  serversChange: [state: ServersState];
}>();

const { t } = useI18n();
const editing = ref(false);
const errorDetail = useDiagnosedConnectError(
  () => props.error,
  () => props.server.url,
);
const others = computed(() =>
  props.serversState.servers.filter((item) => item.id !== props.server.id),
);

function saveServer(next: Server) {
  emit("serversChange", upsertServer(props.serversState, next));
  editing.value = false;
}

function deleteServer(id: string) {
  emit("serversChange", removeServer(props.serversState, id));
  editing.value = false;
}
</script>

<template>
  <div class="setup">
    <div class="setup-panel">
      <Brand />
      <div :class="styles.connectionErrorHeader">
        <span :class="styles.connectionErrorIcon">
          <AppIcon
            name="cloud_off"
            :size="22"
          />
        </span>
        <div>
          <h1>{{ t("Connection failed") }}</h1>
          <div :class="styles.connectionErrorServer">
            {{ serverDisplayName(server) }}
            <span :class="styles.connectionErrorUrl">{{ server.url }}</span>
          </div>
        </div>
      </div>

      <div class="banner error">
        <AppIcon name="warning_amber" />
        <div>{{ errorDetail }}</div>
      </div>

      <div
        class="row-actions"
        :class="styles.actionsRow"
      >
        <AppButton
          variant="primary"
          :disabled="reconnecting"
          @click="emit('retry')"
        >
          <AppSpinner
            v-if="reconnecting"
            :size="16"
          />
          {{ reconnecting ? t("Reconnecting...") : t("Retry") }}
        </AppButton>
        <AppButton @click="editing = true">
          {{ t("Edit Server") }}
        </AppButton>
      </div>

      <div
        v-if="others.length > 0"
        :class="styles.connectionErrorSwitch"
      >
        <div :class="styles.connectionErrorSwitchTitle">
          {{ t("Switch to another server") }}
        </div>
        <button
          v-for="item in others"
          :key="item.id"
          type="button"
          :class="styles.connectionErrorSwitchItem"
          @click="emit('serversChange', { servers: serversState.servers, activeId: item.id })"
        >
          <AppIcon
            name="dns"
            :size="14"
          />
          <span class="server-row-name">{{ serverDisplayName(item) }}</span>
          <span class="server-row-url">{{ item.url }}</span>
          <span class="settings-row-chevron">
            <AppIcon
              name="keyboard_arrow_right"
              :size="14"
            />
          </span>
        </button>
      </div>
    </div>

    <ServerDialog
      v-model="editing"
      :server="server"
      :can-delete="true"
      @save="saveServer"
      @delete="deleteServer"
      @close="editing = false"
    />
  </div>
</template>
