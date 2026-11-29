<script setup lang="ts">
import { computed, ref } from "vue";

import { serverDisplayName, type Server, type ServersState } from "../api/config";
import type { DaemonConnectionState, DesktopHost } from "../app/desktop";
import { useI18n } from "../app/i18n";
import { AppButton, AppDialog, AppIcon, AppSpinner, Brand } from "../components/ui";
import styles from "./ConnectionErrorView.module.css";

const props = defineProps<{
  host: DesktopHost;
  state: DaemonConnectionState;
  serversState: ServersState;
}>();

const emit = defineEmits<{
  selectServer: [server: Server];
}>();

const { t } = useI18n();
const connecting = computed(() => props.state.phase === "connecting");
const packageServiceMissing = computed(
  () => props.state.phase === "not-installed" && props.host.platform === "linux",
);
const repairing = ref(false);
const repairError = ref<string | null>(null);
const confirmingTakeOver = ref(false);

function runRepair(repair: () => Promise<unknown>, onSuccess?: () => void) {
  repairing.value = true;
  repairError.value = null;
  repair()
    .then(onSuccess)
    .catch((error: unknown) => {
      repairError.value = error instanceof Error ? error.message : String(error);
    })
    .finally(() => {
      repairing.value = false;
    });
}

const title = computed(() => {
  switch (props.state.phase) {
    case "connecting":
      return t("Connecting...");
    case "not-installed":
      return t("The sing-box service is not installed");
    case "not-running":
      return t("The sing-box service is not running");
    case "owned-by-other-user":
      return t("sing-box is being used by another user");
    case "version-mismatch":
      return t("Incompatible service version");
    default:
      return t("Cannot connect to the sing-box service");
  }
});

const displayedError = computed(() => repairError.value ?? props.state.errorMessage);
</script>

<template>
  <div class="setup">
    <div class="setup-panel">
      <Brand :product="null" />
      <div :class="styles.connectionErrorHeader">
        <span :class="styles.connectionErrorIcon">
          <AppSpinner
            v-if="connecting"
            :size="20"
          />
          <AppIcon
            v-else
            name="cloud_off"
            :size="22"
          />
        </span>
        <div>
          <h1>{{ title }}</h1>
          <div
            v-if="state.daemonVersion !== undefined"
            :class="styles.connectionErrorServer"
          >
            {{
              state.bundledDaemonVersion !== undefined
                ? `${state.daemonVersion} → ${state.bundledDaemonVersion}`
                : state.daemonVersion
            }}
          </div>
        </div>
      </div>

      <div
        v-if="displayedError !== undefined"
        class="banner error"
      >
        <AppIcon name="warning_amber" />
        <div>{{ displayedError }}</div>
      </div>

      <div
        v-if="state.phase === 'owned-by-other-user'"
        class="banner"
      >
        <AppIcon name="info" />
        <div>
          {{ t("You can take control, which will stop the other user's sing-box service.") }}
        </div>
      </div>

      <div
        v-if="packageServiceMissing"
        class="banner error"
      >
        <AppIcon name="warning_amber" />
        <div>{{ t("Reinstall sing-box to restore the system service.") }}</div>
      </div>

      <div
        v-if="!packageServiceMissing"
        class="row-actions"
        :class="styles.actionsRow"
      >
        <AppButton
          v-if="state.phase === 'owned-by-other-user'"
          variant="danger"
          :disabled="repairing"
          @click="confirmingTakeOver = true"
        >
          {{ t("Take Over") }}
        </AppButton>
        <AppButton
          v-else-if="state.phase === 'not-installed'"
          variant="primary"
          :disabled="repairing"
          @click="runRepair(host.setup.repairInstall)"
        >
          <AppSpinner
            v-if="repairing"
            :size="16"
          />
          {{ t("Install") }}
        </AppButton>
        <AppButton
          v-else-if="state.phase === 'version-mismatch'"
          variant="primary"
          :disabled="repairing"
          @click="runRepair(host.setup.repairInstall)"
        >
          <AppSpinner
            v-if="repairing"
            :size="16"
          />
          {{ t("Upgrade") }}
        </AppButton>
        <AppButton
          v-else-if="state.phase === 'not-running'"
          variant="primary"
          :disabled="repairing"
          @click="runRepair(host.setup.repairStart)"
        >
          <AppSpinner
            v-if="repairing"
            :size="16"
          />
          {{ t("Start") }}
        </AppButton>
        <AppButton
          v-else
          variant="primary"
          :disabled="connecting"
          @click="host.daemon.retryConnection()"
        >
          <AppSpinner
            v-if="connecting"
            :size="16"
          />
          {{ connecting ? t("Connecting...") : t("Retry") }}
        </AppButton>
      </div>

      <div
        v-if="serversState.servers.length > 0"
        :class="styles.connectionErrorSwitch"
      >
        <div :class="styles.connectionErrorSwitchTitle">
          {{ t("Connect to a remote server") }}
        </div>
        <button
          v-for="server in serversState.servers"
          :key="server.id"
          type="button"
          :class="styles.connectionErrorSwitchItem"
          @click="emit('selectServer', server)"
        >
          <AppIcon
            name="dns"
            :size="14"
          />
          <span class="server-row-name">{{ serverDisplayName(server) }}</span>
          <span class="server-row-url">{{ server.url }}</span>
          <span class="settings-row-chevron">
            <AppIcon
              name="keyboard_arrow_right"
              :size="14"
            />
          </span>
        </button>
      </div>
    </div>

    <AppDialog
      v-model="confirmingTakeOver"
      :title="t('Take Over sing-box?')"
      :close-on-click-modal="!repairing"
      :close-on-escape="!repairing"
    >
      <p class="dialog-message">
        {{ t("The other user's sing-box service will stop.") }}
      </p>
      <div class="dialog-actions-equal">
        <AppButton
          :disabled="repairing"
          @click="confirmingTakeOver = false"
        >
          {{ t("Cancel") }}
        </AppButton>
        <AppButton
          variant="danger"
          :disabled="repairing"
          @click="runRepair(host.service.takeOver, () => { confirmingTakeOver = false; })"
        >
          <AppSpinner
            v-if="repairing"
            :size="16"
          />
          <template v-else>
            {{ t("Stop and Take Over") }}
          </template>
        </AppButton>
      </div>
    </AppDialog>
  </div>
</template>
