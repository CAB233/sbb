<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import { formatRelativeTime } from "../../api/format";
import { useApi, useNow } from "../../app/context";
import { showError } from "../../app/errorStore";
import { useStreamingAction } from "../../app/hooks";
import { useI18n } from "../../app/i18n";
import {
  AppButton,
  AppDialog,
  AppIcon,
  AppIconButton,
  Badge,
  CopyValue,
  DataLine,
  DetailSection,
  DetailShell,
  Sparkline,
} from "../../components/ui";
import type {
  TailscaleEndpointStatus,
  TailscalePeer,
  TailscalePingResponse,
} from "../../gen/daemon/started_service_pb";
import { peerDisplayName } from "../../lib/tailscaleSSH";
import { isSSHRemembered } from "../TailscaleSSHConnect";
import styles from "../TailscaleView.module.css";

defineOptions({ inheritAttrs: false });

const {
  endpoint,
  peer,
  isSelf = false,
  canSendFiles = false,
} = defineProps<{
  endpoint: TailscaleEndpointStatus | undefined;
  peer: TailscalePeer | undefined;
  isSelf?: boolean;
  canSendFiles?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  connectSsh: [peer: TailscalePeer];
  editSsh: [peer: TailscalePeer];
  pickFiles: [peer: TailscalePeer];
  dropFiles: [peer: TailscalePeer, files: File[]];
}>();

const api = useApi();
const { t, language } = useI18n();
const now = useNow(30_000);

const confirmingLogout = shallowRef(false);
const dropZoneActive = shallowRef(false);

const open = computed(() => endpoint !== undefined && peer !== undefined);
const title = computed(() => (peer ? peerDisplayName(peer) : ""));
const ipv4 = computed(() => peer?.tailscaleIPs.find((address) => !address.includes(":")));
const ipv6 = computed(() => peer?.tailscaleIPs.find((address) => address.includes(":")));
const sshAvailable = computed(
  () => !isSelf && peer !== undefined && peer.online && peer.sshHostKeys.length > 0,
);
const sshRemembered = computed(() => (peer ? isSSHRemembered(peer.stableID) : false));
const canLogout = computed(() => isSelf && endpoint !== undefined && !endpoint.keyAuth);

// Streaming ping
const pingHistory = shallowRef<number[]>([]);
const pingLatest = shallowRef<TailscalePingResponse | null>(null);
const {
  running: pingRunning,
  error: pingError,
  reportError: reportPingError,
  start: startPingAction,
  stop: stopPing,
} = useStreamingAction();

watch(
  () => [endpoint?.endpointTag ?? "", peer?.stableID ?? "", open.value] as const,
  () => {
    stopPing();
    pingHistory.value = [];
    pingLatest.value = null;
    if (!open.value) {
      confirmingLogout.value = false;
      dropZoneActive.value = false;
    }
  },
);

function startPing() {
  if (!endpoint || !peer) {
    return;
  }
  const endpointTag = endpoint.endpointTag;
  const peerIP = peer.tailscaleIPs[0] ?? "";
  startPingAction(async (signal) => {
    pingHistory.value = [];
    pingLatest.value = null;
    for await (const response of api.value.client.startTailscalePing(
      { endpointTag, peerIP },
      { signal },
    )) {
      if (response.error !== "") {
        reportPingError(response.error);
        continue;
      }
      pingLatest.value = response;
      const next = pingHistory.value.concat(response.latencyMs);
      pingHistory.value = next.length > 30 ? next.slice(next.length - 30) : next;
    }
  });
}

function confirmLogout() {
  confirmingLogout.value = false;
  if (!endpoint) {
    return;
  }
  void api.value.tailscaleLogout(endpoint.endpointTag).catch(showError);
  emit("close");
}

function onDropZoneDragOver(event: DragEvent) {
  if (!canSendFiles || !event.dataTransfer?.types.includes("Files")) {
    return;
  }
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  dropZoneActive.value = true;
}

function onDropZoneDragLeave(event: DragEvent) {
  const target = event.relatedTarget;
  if (target instanceof Node && (event.currentTarget as HTMLElement | null)?.contains(target)) {
    return;
  }
  dropZoneActive.value = false;
}

function onDropZoneDrop(event: DragEvent) {
  if (!peer || !canSendFiles) {
    return;
  }
  event.preventDefault();
  dropZoneActive.value = false;
  emit("dropFiles", peer, Array.from(event.dataTransfer?.files ?? []));
}
</script>

<template>
  <DetailShell :open="open" back-label="Tailscale" :title="title" @close="emit('close')">
    <template v-if="peer" #accessory>
      <Badge :tone="peer.online ? 'good' : 'neutral'">
        {{ peer.online ? t("Connected") : t("Not connected") }}
      </Badge>
    </template>

    <template v-if="endpoint && peer">
      <template v-if="isSelf && (endpoint.networkName !== '' || canLogout)">
        <DetailSection v-if="endpoint.networkName !== ''" :title="t('Network')">
          <DataLine :label="t('Network')" :value="endpoint.networkName" />
        </DetailSection>
        <div v-if="canLogout" class="row-actions" :class="styles.actionRow">
          <AppButton variant="danger" size="small" @click="confirmingLogout = true">
            <AppIcon name="logout" :size="13" />
            {{ t("Log out") }}
          </AppButton>
        </div>
      </template>

      <DetailSection :title="t('Addresses')">
        <DataLine v-if="peer.dnsName !== ''" label="MagicDNS">
          <CopyValue :value="peer.dnsName.replace(/\.$/, '')" />
        </DataLine>
        <DataLine :label="t('Hostname')">
          <CopyValue :value="peer.hostName" />
        </DataLine>
        <DataLine v-if="ipv4" label="IPv4">
          <CopyValue :value="ipv4" />
        </DataLine>
        <DataLine v-if="ipv6" label="IPv6">
          <CopyValue :value="ipv6" />
        </DataLine>
      </DetailSection>

      <DetailSection v-if="!isSelf && peer.online" :title="t('Ping')">
        <template #accessory>
          <AppIconButton
            :title="pingRunning ? t('Stop') : t('Start')"
            @click="pingRunning ? stopPing() : startPing()"
          >
            <AppIcon :name="pingRunning ? 'stop' : 'play_arrow'" :size="13" />
          </AppIconButton>
        </template>

        <div v-if="pingError !== ''" class="hint" :class="styles.pingError">
          {{ pingError }}
        </div>
        <template v-if="pingLatest">
          <DataLine
            :label="
              pingLatest.isDirect
                ? t('Direct connection')
                : pingLatest.peerRelay !== ''
                  ? t('Peer relay connection')
                  : t('DERP-relayed connection')
            "
            :value="`${pingLatest.latencyMs.toFixed(1)} ms`"
          />
          <DataLine
            v-if="!pingLatest.isDirect && pingLatest.peerRelay !== ''"
            :label="t('Peer relay')"
            :value="pingLatest.peerRelay"
          />
          <DataLine
            v-if="!pingLatest.isDirect && pingLatest.peerRelay === '' && pingLatest.derpRegionCode !== ''"
            :label="t('DERP region')"
            :value="pingLatest.derpRegionCode"
          />
          <DataLine
            v-if="pingLatest.isDirect && pingLatest.endpoint !== ''"
            :label="t('Endpoint')"
            :value="pingLatest.endpoint"
          />
          <div :class="styles.pingSparkline">
            <Sparkline
              :data="pingHistory"
              :color="pingLatest.isDirect ? 'var(--good)' : 'var(--info)'"
              :height="56"
            />
          </div>
        </template>
        <div
          v-if="pingRunning && !pingLatest && pingError === ''"
          class="hint"
          :class="styles.pingHint"
        >
          {{ t("Connecting...") }}
        </div>
        <div v-if="!pingLatest && !pingRunning" class="hint" :class="styles.pingHint">
          {{ t("No data") }}
        </div>
      </DetailSection>

      <template v-if="canSendFiles">
        <div class="drawer-section">Taildrop</div>
        <button
          type="button"
          :class="[styles.dropZone, dropZoneActive && styles.dropZoneActive]"
          @click="emit('pickFiles', peer)"
          @dragover="onDropZoneDragOver"
          @dragleave="onDropZoneDragLeave"
          @drop="onDropZoneDrop"
        >
          <AppIcon name="upload_file" :size="18" />
          {{ t("Drop files here to send, or click to select") }}
        </button>
      </template>

      <DetailSection :title="t('Details')">
        <DataLine v-if="peer.os !== ''" :label="t('OS')" :value="peer.os" />
        <DataLine
          :label="t('Key expiry')"
          :value="
            peer.expired
              ? t('Expired')
              : peer.keyExpiry > 0n
                ? formatRelativeTime(Number(peer.keyExpiry) * 1000, now, language)
                : t('Disabled')
          "
        />
        <DataLine
          v-if="!peer.online && peer.lastSeen > 0n"
          :label="t('Last seen')"
          :value="formatRelativeTime(Number(peer.lastSeen) * 1000, now, language)"
        />
        <DataLine
          v-if="peer.exitNodeOption"
          :label="t('Exit node')"
          :value="peer.exitNode ? t('Active') : t('Available')"
        />
        <DataLine v-if="peer.shareeNode" :label="t('Shared in')" :value="t('Yes')" />
      </DetailSection>

      <div v-if="sshAvailable" class="row-actions" :class="styles.sshActions">
        <AppButton v-if="sshRemembered" @click="emit('editSsh', peer)">
          <AppIcon name="edit" :size="13" />
          {{ t("Edit SSH Configuration") }}
        </AppButton>
        <AppButton variant="primary" @click="emit('connectSsh', peer)">
          <AppIcon name="terminal" :size="13" />
          {{ t("Connect via SSH") }}
        </AppButton>
      </div>
    </template>
  </DetailShell>

  <AppDialog v-model="confirmingLogout" :title="t('Log out')">
    <div class="dialog-message">{{ t("Log out from this Tailscale network?") }}</div>
    <div class="row-actions dialog-actions">
      <AppButton @click="confirmingLogout = false">{{ t("Cancel") }}</AppButton>
      <AppButton variant="danger" @click="confirmLogout">{{ t("Log out") }}</AppButton>
    </div>
  </AppDialog>
</template>
