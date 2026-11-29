<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from "vue";
import {
  MiuixArrowPreference,
  MiuixBasicComponent,
  MiuixCard,
  MiuixDivider,
  MiuixSmallTitle,
} from "miuix-vue";

import { formatRelativeTime, isHttpUrl, type DelayTone } from "../api/format";
import { useStream } from "../api/stream";
import { useSupportsCapability } from "../app/capabilities";
import { navigate, useApi, useIsMobile, useNow } from "../app/context";
import { useI18n } from "../app/i18n";
import StreamStates from "../components/StreamStates.vue";
import ToolsPageHeader from "../components/ToolsPageHeader.vue";
import {
  AppDialog,
  AppIcon,
  AppMenu,
  AppMenuItem,
  Badge,
  CopyValue,
  QRCode,
  StateDot,
} from "../components/ui";
import type { TailscaleEndpointStatus, TailscalePeer } from "../gen/daemon/started_service_pb";
import { useTaildropSendSessions } from "../lib/taildropSend";
import { allPeers, peerDisplayName } from "../lib/tailscaleSSH";
import { taildropPath, useTaildropSend } from "./TaildropView";
import { useTailscaleSSH } from "./TailscaleSSHConnect";
import SSHPromptDialog from "./tools/SSHPromptDialog.vue";
import TailscaleExitNodePicker from "./tools/TailscaleExitNodePicker.vue";
import TailscalePeerDetail from "./tools/TailscalePeerDetail.vue";
import TerminalOverlay from "./tools/TerminalOverlay.vue";
import styles from "./TailscaleView.module.css";

defineOptions({ inheritAttrs: false });

const BACKEND_STATE_TONES: Record<string, DelayTone> = {
  Running: "good",
  NeedsLogin: "bad",
  NeedsMachineAuth: "bad",
  Starting: "medium",
};

const { tag } = defineProps<{
  tag: string;
}>();

const api = useApi();
const { t, language } = useI18n();
const tailscale = useStream(() => api.value.tailscale);
const isMobile = useIsMobile();
const now = useNow(30_000);

const peerDetail = shallowRef<string | null>(null);
const exitPickerOpen = shallowRef(false);
const authQROpen = shallowRef(false);
const dropTargetPeerId = shallowRef<string | null>(null);

const taildropInputRef = useTemplateRef<HTMLInputElement>("taildropInput");
const taildropSupported = useSupportsCapability("taildrop");
const taildrop = useTaildropSend(
  () => tag,
  () => taildropInputRef.value,
);
const taildropSessions = useTaildropSendSessions(api, () => tag);
const taildropSending = computed(() => taildropSessions.value.length > 0);
const taildropFailed = computed(() =>
  taildropSessions.value.some((session) => session.error !== ""),
);

const {
  promptOpen: sshPromptOpen,
  promptPeer: sshPromptPeer,
  mobileSession: sshMobileSession,
  activeTag: sshActiveTag,
  connect: connectSsh,
  prompt: promptSsh,
  setPromptOpen: setSshPromptOpen,
  cancelPrompt: cancelSshPrompt,
  confirmPrompt: confirmSshPrompt,
  closeMobileSession: closeSshMobileSession,
} = useTailscaleSSH(() => tag);

const endpoint = computed<TailscaleEndpointStatus | undefined>(() =>
  tailscale.value.data.endpoints.find((entry) => entry.endpointTag === tag),
);
const peers = computed(() => allPeers(endpoint.value));
const exitNodeCandidates = computed(() => peers.value.filter((peer) => peer.exitNodeOption));
const running = computed(() => endpoint.value?.backendState === "Running");
const peerGroups = computed(() =>
  (endpoint.value?.userGroups ?? []).filter((group) => group.peers.length > 0),
);

const detailPeer = computed<TailscalePeer | undefined>(() =>
  peerDetail.value === "self"
    ? endpoint.value?.self
    : peers.value.find((peer) => peer.stableID === peerDetail.value),
);
const detailOpen = computed(() => endpoint.value !== undefined && detailPeer.value !== undefined);
const isDetailSelf = computed(() => peerDetail.value === "self");

function canSendFiles(peer: TailscalePeer): boolean {
  return (
    taildropSupported.value &&
    endpoint.value !== undefined &&
    endpoint.value.canShareFiles &&
    peer.online &&
    peer.canReceiveFiles
  );
}

const detailCanSendFiles = computed(
  () => detailPeer.value !== undefined && !isDetailSelf.value && canSendFiles(detailPeer.value),
);

const pageTitle = computed(() =>
  tailscale.value.data.endpoints.length > 1 && tag !== ""
    ? t("Tailscale: {tag}", { tag })
    : "Tailscale",
);

const showTaildropRow = computed(() => {
  const ep = endpoint.value;
  if (!ep || !running.value || !taildropSupported.value) {
    return false;
  }
  return ep.waitingFileCount > 0 || ep.receivingFileCount > 0 || taildropSending.value;
});

const taildropLineText = computed(() => {
  const ep = endpoint.value;
  if (!ep) {
    return "";
  }
  if (ep.waitingFileCount === 1) {
    return t("1 file");
  }
  if (ep.waitingFileCount > 1) {
    return t("{count} files", { count: ep.waitingFileCount });
  }
  if (ep.receivingFileCount > 0) {
    return t("Receive");
  }
  return taildropSending.value ? t("Send") : "";
});

function onPeerDragOver(peer: TailscalePeer, event: DragEvent) {
  if (!canSendFiles(peer) || !event.dataTransfer?.types.includes("Files")) {
    return;
  }
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  dropTargetPeerId.value = peer.stableID;
}

function onPeerDragLeave(peer: TailscalePeer, event: DragEvent) {
  const target = event.relatedTarget;
  if (target instanceof Node && (event.currentTarget as HTMLElement | null)?.contains(target)) {
    return;
  }
  if (dropTargetPeerId.value === peer.stableID) {
    dropTargetPeerId.value = null;
  }
}

function onPeerDrop(peer: TailscalePeer, event: DragEvent) {
  if (!canSendFiles(peer)) {
    return;
  }
  event.preventDefault();
  dropTargetPeerId.value = null;
  taildrop.send(peer, Array.from(event.dataTransfer?.files ?? []));
}

function peerExpiringSoon(peer: TailscalePeer): boolean {
  return (
    !peer.expired &&
    peer.keyExpiry > 0n &&
    Number(peer.keyExpiry) * 1000 - now.value < 30 * 86400_000
  );
}

function peerCanSSH(peer: TailscalePeer): boolean {
  return peer.online && peer.sshHostKeys.length > 0 && peer.tailscaleIPs.length > 0;
}
</script>

<template>
  <div v-if="!(isMobile && detailOpen)" class="page">
    <ToolsPageHeader :title="pageTitle" />
    <StreamStates
      :snapshot="tailscale"
      :loaded="tailscale.data.loaded"
      :empty="!endpoint"
      empty-icon="hub"
      :empty-message="t('Endpoint not found')"
    />

    <div v-if="endpoint" class="settings-stack">
      <section class="miuix-section">
        <MiuixSmallTitle :text="t('Status')" />
        <MiuixCard>
          <MiuixBasicComponent :title="t('State')" :clickable="false">
            <template #start>
              <AppIcon name="power_settings_new" :size="18" :class="styles.statusIcon" />
            </template>
            <template #end>
              <span :class="styles.statusValue">
                <StateDot :tone="BACKEND_STATE_TONES[endpoint.backendState] ?? 'neutral'" />
                {{ endpoint.stateText }}
              </span>
            </template>
          </MiuixBasicComponent>

          <template v-if="running && endpoint.self">
            <MiuixDivider />
            <MiuixArrowPreference :title="t('This device')" @click="peerDetail = 'self'">
              <template #start>
                <AppIcon name="computer" :size="18" :class="styles.statusIcon" />
              </template>
              <template #end>
                <span class="nav-row-detail">{{ peerDisplayName(endpoint.self) }}</span>
              </template>
            </MiuixArrowPreference>
          </template>

          <template v-if="running && exitNodeCandidates.length > 0">
            <MiuixDivider />
            <MiuixArrowPreference :title="t('Exit node')" @click="exitPickerOpen = true">
              <template #start>
                <AppIcon name="router" :size="18" :class="styles.statusIcon" />
              </template>
              <template #end>
                <span class="nav-row-detail">
                  {{ endpoint.exitNode ? peerDisplayName(endpoint.exitNode) : t("Disabled") }}
                </span>
              </template>
            </MiuixArrowPreference>
          </template>

          <template v-if="showTaildropRow">
            <MiuixDivider />
            <MiuixArrowPreference title="Taildrop" @click="navigate(taildropPath(tag))">
              <template #start>
                <AppIcon name="download" :size="18" :class="styles.statusIcon" />
              </template>
              <template #end>
                <Badge v-if="taildropFailed" tone="danger">!</Badge>
                <span v-else class="nav-row-detail">{{ taildropLineText }}</span>
              </template>
            </MiuixArrowPreference>
          </template>

          <template v-if="endpoint.authURL !== ''">
            <template v-if="isHttpUrl(endpoint.authURL)">
              <MiuixDivider />
              <a
                :class="styles.statusLink"
                :href="endpoint.authURL"
                target="_blank"
                rel="noreferrer"
              >
                <AppIcon name="open_in_new" :size="18" :class="styles.statusIcon" />
                <span>{{ t("Open auth URL") }}</span>
              </a>
            </template>
            <MiuixDivider />
            <MiuixBasicComponent
              :title="t('Show auth URL QR code')"
              clickable
              @click="authQROpen = true"
            >
              <template #start>
                <AppIcon name="qr_code" :size="18" :class="styles.statusIcon" />
              </template>
            </MiuixBasicComponent>
          </template>
        </MiuixCard>
      </section>

      <template v-if="running && peerGroups.length > 0">
        <section
          v-for="group in peerGroups"
          :key="group.userID.toString()"
          class="miuix-section"
        >
          <MiuixSmallTitle :text="group.displayName || group.loginName" />
          <MiuixCard :class="styles.peerList">
            <div
              v-for="peer in group.peers"
              :key="peer.stableID"
              :class="[
                styles.peerItem,
                dropTargetPeerId === peer.stableID && styles.peerItemDropTarget,
              ]"
              @dragover="onPeerDragOver(peer, $event)"
              @dragleave="onPeerDragLeave(peer, $event)"
              @drop="onPeerDrop(peer, $event)"
            >
              <button
                type="button"
                :class="styles.peerItemMain"
                @click="peerDetail = peer.stableID"
              >
                <StateDot :tone="peer.online ? 'good' : undefined" />
                <span class="peer-name">{{ peerDisplayName(peer) }}</span>
                <span class="peer-address">{{ peer.tailscaleIPs[0] ?? "" }}</span>
                <span v-if="peer.online" class="badges">
                  <Badge v-if="peer.shareeNode" tone="danger">{{ t("Shared in") }}</Badge>
                  <Badge v-if="peer.exitNode" tone="info">{{ t("Exit node") }}</Badge>
                  <Badge v-if="peer.expired" tone="danger">{{ t("Expired") }}</Badge>
                  <Badge v-if="peerExpiringSoon(peer)">
                    {{
                      t("Expires {time}", {
                        time: formatRelativeTime(Number(peer.keyExpiry) * 1000, now, language),
                      })
                    }}
                  </Badge>
                  <Badge v-if="peer.sshHostKeys.length > 0" tone="good">SSH</Badge>
                </span>
              </button>
              <AppMenu v-if="peerCanSSH(peer)" :class="styles.peerMenu" icon="more_horiz">
                <AppMenuItem icon="terminal" @select="connectSsh(peer)">
                  {{ t("Connect via SSH") }}
                </AppMenuItem>
              </AppMenu>
            </div>
          </MiuixCard>
        </section>
      </template>
    </div>
  </div>

  <TailscalePeerDetail
    :endpoint="endpoint"
    :peer="detailPeer"
    :is-self="isDetailSelf"
    :can-send-files="detailCanSendFiles"
    @close="peerDetail = null"
    @connect-ssh="connectSsh"
    @edit-ssh="promptSsh"
    @pick-files="taildrop.pick"
    @drop-files="taildrop.send"
  />

  <TailscaleExitNodePicker
    v-model="exitPickerOpen"
    :endpoint="endpoint"
    :candidates="exitNodeCandidates"
  />

  <AppDialog v-model="authQROpen" :title="t('Auth URL')">
    <template v-if="endpoint && endpoint.authURL !== ''">
      <QRCode :value="endpoint.authURL" />
      <CopyValue :value="endpoint.authURL" :class="styles.qrCopy" />
    </template>
  </AppDialog>

  <SSHPromptDialog
    :model-value="sshPromptOpen"
    :peer="sshPromptPeer"
    @update:model-value="setSshPromptOpen"
    @cancel="cancelSshPrompt"
    @connect="confirmSshPrompt"
  />

  <TerminalOverlay
    v-if="sshMobileSession"
    :tag="sshActiveTag"
    :initial-session="sshMobileSession"
    @close="closeSshMobileSession"
  />

  <input
    ref="taildropInput"
    :class="styles.fileInput"
    type="file"
    multiple
    @change="taildrop.onInputChange"
  />
</template>
