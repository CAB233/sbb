<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { MiuixArrowPreference, MiuixCard, MiuixSmallTitle } from "miuix-vue";

import {
  removeServer,
  serverDisplayName,
  upsertServer,
  type Server,
  type ServersState,
} from "../../api/config";
import { useDesktopHost } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppIcon, AppIconButton } from "../../components/ui";
import styles from "../SettingsView.module.css";
import ServerDialog from "./ServerDialog.vue";
import SettingsPageHeader from "./SettingsPageHeader.vue";

const { serversState } = defineProps<{
  serversState: ServersState;
}>();

const emit = defineEmits<{
  serversChange: [state: ServersState];
}>();

const { t } = useI18n();
const host = useDesktopHost();
const editing = shallowRef<Server | "new" | null>(null);

const editingServer = computed(() => (editing.value === "new" ? null : editing.value));
const canDelete = computed(
  () => editing.value !== "new" && serversState.servers.length > 0,
);

function saveServer(server: Server) {
  emit("serversChange", upsertServer(serversState, server));
  editing.value = null;
}

function deleteServer(id: string) {
  emit("serversChange", removeServer(serversState, id));
  editing.value = null;
}

function onDialogToggle(open: boolean) {
  if (!open) {
    editing.value = null;
  }
}
</script>

<template>
  <div class="page">
    <SettingsPageHeader :title="host !== null ? t('Remote Control') : t('Servers')">
      <template #actions>
        <AppIconButton
          :aria-label="t('New Server')"
          :title="t('New Server')"
          @click="editing = 'new'"
        >
          <AppIcon name="add" :size="18" />
        </AppIconButton>
      </template>
    </SettingsPageHeader>

    <div class="miuix-section">
      <MiuixSmallTitle v-if="host !== null" :text="t('Servers')" />
      <MiuixCard :class="[styles.groupCard, styles.serverList]">
        <div v-if="serversState.servers.length === 0" :class="styles.emptyRow">
          {{ t("No servers") }}
        </div>
        <MiuixArrowPreference
          v-for="server in serversState.servers"
          :key="server.id"
          :title="serverDisplayName(server)"
          :summary="server.url"
          @click="editing = server"
        />
      </MiuixCard>
    </div>

    <ServerDialog
      :model-value="editing !== null"
      :server="editingServer"
      :can-delete="canDelete"
      @update:model-value="onDialogToggle"
      @save="saveServer"
      @delete="deleteServer"
    />
  </div>
</template>
