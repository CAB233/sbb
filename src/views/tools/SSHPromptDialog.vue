<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { MiuixInput, MiuixSwitch } from "miuix-vue";

import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, AppField } from "../../components/ui";
import type { TailscalePeer } from "../../gen/daemon/started_service_pb";
import {
  loadSSHPrefs,
  peerDisplayName,
  SSH_DEFAULT_TERMINAL_TYPE,
  SSH_DEFAULT_USERNAME,
} from "../../lib/tailscaleSSH";
import styles from "../TailscaleView.module.css";

const open = defineModel<boolean>({ default: false });

const { peer } = defineProps<{
  peer: TailscalePeer | null;
}>();

const emit = defineEmits<{
  cancel: [];
  connect: [username: string, terminalType: string, remember: boolean];
}>();

const { t } = useI18n();
const username = shallowRef(SSH_DEFAULT_USERNAME);
const terminalType = shallowRef(SSH_DEFAULT_TERMINAL_TYPE);
const remember = shallowRef(false);

const summary = computed(() => (peer ? peerDisplayName(peer) : ""));

watch(
  () => [open.value, peer?.stableID ?? ""] as const,
  ([isOpen, stableID]) => {
    if (!isOpen || stableID === "") {
      return;
    }
    const initial = loadSSHPrefs()[stableID];
    username.value = initial?.username ?? SSH_DEFAULT_USERNAME;
    terminalType.value = initial?.terminalType ?? SSH_DEFAULT_TERMINAL_TYPE;
    remember.value = initial?.remember ?? false;
  },
  { immediate: true },
);

function onUpdateOpen(nextOpen: boolean) {
  open.value = nextOpen;
  if (!nextOpen) {
    emit("cancel");
  }
}

function cancel() {
  open.value = false;
  emit("cancel");
}

function submit() {
  const trimmed = username.value.trim();
  if (trimmed === "") {
    return;
  }
  emit(
    "connect",
    trimmed,
    terminalType.value.trim() || SSH_DEFAULT_TERMINAL_TYPE,
    remember.value,
  );
}
</script>

<template>
  <AppDialog
    :model-value="open"
    :title="t('SSH Configuration')"
    :summary="summary"
    @update:model-value="onUpdateOpen"
  >
    <AppField :label="t('Username')">
      <MiuixInput v-model="username" @keydown.enter="submit" />
    </AppField>
    <AppField :label="t('Terminal type')">
      <MiuixInput v-model="terminalType" @keydown.enter="submit" />
    </AppField>
    <div class="toggle-line">
      <span>{{ t("Remember SSH options") }}</span>
      <MiuixSwitch v-model="remember" />
    </div>
    <div class="hint" :class="styles.sshHints">
      <div>
        {{
          t(
            "If enabled, Connect will open the session directly without asking again. This also applies to the shortcut menu on this peer's entry in the peer list.",
          )
        }}
      </div>
      <div>
        {{
          t(
            "This peer will also appear in the New Session menu when connected to other peers via SSH.",
          )
        }}
      </div>
    </div>
    <div class="row-actions dialog-actions">
      <AppButton @click="cancel">{{ t("Cancel") }}</AppButton>
      <AppButton variant="primary" :disabled="username.trim() === ''" @click="submit">
        {{ t("Connect") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
