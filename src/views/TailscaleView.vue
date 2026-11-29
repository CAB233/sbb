<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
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
import { showError } from "../app/errorStore";
import { useStreamingAction } from "../app/hooks";
import { useI18n } from "../app/i18n";
import StreamStates from "../components/StreamStates.vue";
import ToolsPageHeader from "../components/ToolsPageHeader.vue";
import {
  AppBottomSheet,
  AppButton,
  AppDialog,
  AppIcon,
  AppIconButton,
  AppMenu,
  AppMenuItem,
  Badge,
  CopyValue,
  DataLine,
  DetailSection,
  DetailShell,
  QRCode,
  SearchInput,
  Sparkline,
  StateDot,
} from "../components/ui";
import type {
  TailscaleEndpointStatus,
  TailscalePeer,
  TailscalePingResponse,
} from "../gen/daemon/started_service_pb";
import { useTaildropSendSessions } from "../lib/taildropSend";
import { allPeers, loadSSHPrefs, peerDisplayName } from "../lib/tailscaleSSH";
import { taildropPath, useTaildropSend } from "./TaildropView";
import { useTailscaleSSH } from "./TailscaleSSHConnect";
import SSHPromptDialog from "./tools/SSHPromptDialog.vue";
import TerminalOverlay from "./tools/TerminalOverlay.vue";
import styles from "./TailscaleView.module.css";

const BACKEND_STATE_TONES: Record<string, DelayTone> = {
  Running: "good",
  NeedsLogin: "bad",
  NeedsMachineAuth: "bad",
  Starting: "medium",
};

const props = defineProps<{
  tag: string;
}>();

const api = useApi();
const { t, language } = useI18n();
const tailscale = useStream(() => api.value.tailscale);
const isMobile = useIsMobile();
const now = useNow(30_000);

const peerDetail = ref<string | null>(null);
const exitPickerOpen = ref(false);
const exitSearch = ref("");
const authQROpen = ref(false);
const confirmingLogout = ref(false);
const sshPrefsVersion = ref(0);

const ssh = useTailscaleSSH(() => props.tag);
const taildropSupported = useSupportsCapability("taildrop");
const taildrop = useTaildropSend(() => props.tag);
const taildropSessions = useTaildropSendSessions(api, () => props.tag);
const taildropSending = computed(() => taildropSessions.value.length > 0);
const taildropFailed = computed(() =>
  taildropSessions.value.some((session) => session.error !== ""),
);

const endpoint = computed<TailscaleEndpointStatus | undefined>(() =>
  tailscale.value.data.endpoints.find((entry) => entry.endpointTag === props.tag),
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
  tailscale.value.data.endpoints.length > 1 && props.tag !== ""
    ? t("Tailscale: {tag}", { tag: props.tag })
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

// Peer drag-and-drop state
const dropTargetPeerId = ref<string | null>(null);
const dropZoneActive = ref(false);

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

function onDropZoneDragOver(event: DragEvent) {
  if (!detailCanSendFiles.value || !event.dataTransfer?.types.includes("Files")) {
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
  const peer = detailPeer.value;
  if (!peer || !detailCanSendFiles.value) {
    return;
  }
  event.preventDefault();
  dropZoneActive.value = false;
  taildrop.send(peer, Array.from(event.dataTransfer?.files ?? []));
}

// Peer detail helpers
const detailIpv4 = computed(() =>
  detailPeer.value?.tailscaleIPs.find((address) => !address.includes(":")),
);
const detailIpv6 = computed(() =>
  detailPeer.value?.tailscaleIPs.find((address) => address.includes(":")),
);
const detailSshAvailable = computed(
  () =>
    !isDetailSelf.value &&
    detailPeer.value !== undefined &&
    detailPeer.value.online &&
    detailPeer.value.sshHostKeys.length > 0,
);
const detailSshRemembered = computed(() => {
  void sshPrefsVersion.value;
  const peer = detailPeer.value;
  return peer ? (loadSSHPrefs()[peer.stableID]?.remember ?? false) : false;
});
const canLogout = computed(
  () => isDetailSelf.value && endpoint.value !== undefined && !endpoint.value.keyAuth,
);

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

function confirmLogout() {
  const ep = endpoint.value;
  confirmingLogout.value = false;
  if (!ep) {
    return;
  }
  void api.value.tailscaleLogout(ep.endpointTag).catch(showError);
  peerDetail.value = null;
}

// Streaming ping for peer detail
const pingHistory = ref<number[]>([]);
const pingLatest = shallowRef<TailscalePingResponse | null>(null);
const {
  running: pingRunning,
  error: pingError,
  reportError: reportPingError,
  start: startPingAction,
  stop: stopPing,
} = useStreamingAction();

watch(
  () => [endpoint.value?.endpointTag ?? "", detailPeer.value?.stableID ?? "", detailOpen.value] as const,
  () => {
    stopPing();
    pingHistory.value = [];
    pingLatest.value = null;
    if (!detailOpen.value) {
      confirmingLogout.value = false;
      dropZoneActive.value = false;
    }
  },
);

function startPing() {
  const ep = endpoint.value;
  const peer = detailPeer.value;
  if (!ep || !peer) {
    return;
  }
  startPingAction(async (signal) => {
    pingHistory.value = [];
    pingLatest.value = null;
    for await (const response of api.value.client.startTailscalePing(
      {
        endpointTag: ep.endpointTag,
        peerIP: peer.tailscaleIPs[0] ?? "",
      },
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

// Exit node picker
const currentExitNodeID = computed(() => endpoint.value?.exitNode?.stableID ?? "");
const filteredExitCandidates = computed(() => {
  const query = exitSearch.value.trim().toLowerCase();
  return exitNodeCandidates.value.filter(
    (peer) =>
      query === "" ||
      peerDisplayName(peer).toLowerCase().includes(query) ||
      peer.hostName.toLowerCase().includes(query) ||
      peer.dnsName.toLowerCase().includes(query) ||
      peer.tailscaleIPs.some((address) => address.includes(query)),
  );
});

function openExitPicker() {
  exitSearch.value = "";
  exitPickerOpen.value = true;
}

function selectExitNode(stableID: string) {
  const ep = endpoint.value;
  exitPickerOpen.value = false;
  if (!ep) {
    return;
  }
  void api.value.setTailscaleExitNode(ep.endpointTag, stableID).catch(showError);
}

function onSshConnectConfirmed(username: string, terminalType: string, remember: boolean) {
  ssh.confirmPrompt(username, terminalType, remember);
  sshPrefsVersion.value += 1;
}

function bindTaildropInput(el: unknown) {
  taildrop.inputRef.value = el instanceof HTMLInputElement ? el : null;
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
            <MiuixArrowPreference :title="t('Exit node')" @click="openExitPicker">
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
                <AppMenuItem icon="terminal" @select="ssh.connect(peer)">
                  {{ t("Connect via SSH") }}
                </AppMenuItem>
              </AppMenu>
            </div>
          </MiuixCard>
        </section>
      </template>
    </div>
  </div>

  <DetailShell
    :open="detailOpen"
    back-label="Tailscale"
    :title="detailPeer ? peerDisplayName(detailPeer) : ''"
    @close="peerDetail = null"
  >
    <template v-if="detailPeer" #accessory>
      <Badge :tone="detailPeer.online ? 'good' : 'neutral'">
        {{ detailPeer.online ? t("Connected") : t("Not connected") }}
      </Badge>
    </template>

    <template v-if="endpoint && detailPeer">
      <template v-if="isDetailSelf && (endpoint.networkName !== '' || canLogout)">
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
        <DataLine v-if="detailPeer.dnsName !== ''" label="MagicDNS">
          <CopyValue :value="detailPeer.dnsName.replace(/\.$/, '')" />
        </DataLine>
        <DataLine :label="t('Hostname')">
          <CopyValue :value="detailPeer.hostName" />
        </DataLine>
        <DataLine v-if="detailIpv4" label="IPv4">
          <CopyValue :value="detailIpv4" />
        </DataLine>
        <DataLine v-if="detailIpv6" label="IPv6">
          <CopyValue :value="detailIpv6" />
        </DataLine>
      </DetailSection>

      <DetailSection v-if="!isDetailSelf && detailPeer.online" :title="t('Ping')">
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
        <div v-if="pingRunning && !pingLatest && pingError === ''" class="hint" :class="styles.pingHint">
          {{ t("Connecting...") }}
        </div>
        <div v-if="!pingLatest && !pingRunning" class="hint" :class="styles.pingHint">
          {{ t("No data") }}
        </div>
      </DetailSection>

      <template v-if="detailCanSendFiles">
        <div class="drawer-section">Taildrop</div>
        <button
          type="button"
          :class="[styles.dropZone, dropZoneActive && styles.dropZoneActive]"
          @click="taildrop.pick(detailPeer)"
          @dragover="onDropZoneDragOver"
          @dragleave="onDropZoneDragLeave"
          @drop="onDropZoneDrop"
        >
          <AppIcon name="upload_file" :size="18" />
          {{ t("Drop files here to send, or click to select") }}
        </button>
      </template>

      <DetailSection :title="t('Details')">
        <DataLine v-if="detailPeer.os !== ''" :label="t('OS')" :value="detailPeer.os" />
        <DataLine
          :label="t('Key expiry')"
          :value="
            detailPeer.expired
              ? t('Expired')
              : detailPeer.keyExpiry > 0n
                ? formatRelativeTime(Number(detailPeer.keyExpiry) * 1000, now, language)
                : t('Disabled')
          "
        />
        <DataLine
          v-if="!detailPeer.online && detailPeer.lastSeen > 0n"
          :label="t('Last seen')"
          :value="formatRelativeTime(Number(detailPeer.lastSeen) * 1000, now, language)"
        />
        <DataLine
          v-if="detailPeer.exitNodeOption"
          :label="t('Exit node')"
          :value="detailPeer.exitNode ? t('Active') : t('Available')"
        />
        <DataLine v-if="detailPeer.shareeNode" :label="t('Shared in')" :value="t('Yes')" />
      </DetailSection>

      <div v-if="detailSshAvailable" class="row-actions" :class="styles.sshActions">
        <AppButton v-if="detailSshRemembered" @click="ssh.prompt(detailPeer)">
          <AppIcon name="edit" :size="13" />
          {{ t("Edit SSH Configuration") }}
        </AppButton>
        <AppButton variant="primary" @click="ssh.connect(detailPeer)">
          <AppIcon name="terminal" :size="13" />
          {{ t("Connect via SSH") }}
        </AppButton>
      </div>
    </template>
  </DetailShell>

  <AppBottomSheet v-if="isMobile" v-model="exitPickerOpen" :title="t('Exit node')">
    <div :class="styles.pickerSearch">
      <SearchInput v-model="exitSearch" />
    </div>
    <div :class="styles.pickerList">
      <button type="button" class="peer-row" @click="selectExitNode('')">
        <span class="peer-name">{{ t("Disabled") }}</span>
        <span v-if="currentExitNodeID === ''" class="badges">
          <AppIcon name="check" :size="14" />
        </span>
      </button>
      <button
        v-for="peer in filteredExitCandidates"
        :key="peer.stableID"
        type="button"
        class="peer-row"
        @click="selectExitNode(peer.stableID)"
      >
        <StateDot :tone="peer.online ? 'good' : undefined" />
        <span class="peer-name">{{ peerDisplayName(peer) }}</span>
        <span class="peer-address">{{ peer.tailscaleIPs[0] ?? "" }}</span>
        <span v-if="currentExitNodeID === peer.stableID" class="badges">
          <AppIcon name="check" :size="14" />
        </span>
      </button>
    </div>
  </AppBottomSheet>

  <AppDialog v-else v-model="exitPickerOpen" :title="t('Exit node')">
    <div :class="styles.pickerSearch">
      <SearchInput v-model="exitSearch" />
    </div>
    <div :class="styles.pickerList">
      <button type="button" class="peer-row" @click="selectExitNode('')">
        <span class="peer-name">{{ t("Disabled") }}</span>
        <span v-if="currentExitNodeID === ''" class="badges">
          <AppIcon name="check" :size="14" />
        </span>
      </button>
      <button
        v-for="peer in filteredExitCandidates"
        :key="peer.stableID"
        type="button"
        class="peer-row"
        @click="selectExitNode(peer.stableID)"
      >
        <StateDot :tone="peer.online ? 'good' : undefined" />
        <span class="peer-name">{{ peerDisplayName(peer) }}</span>
        <span class="peer-address">{{ peer.tailscaleIPs[0] ?? "" }}</span>
        <span v-if="currentExitNodeID === peer.stableID" class="badges">
          <AppIcon name="check" :size="14" />
        </span>
      </button>
    </div>
  </AppDialog>

  <AppDialog v-model="authQROpen" :title="t('Auth URL')">
    <template v-if="endpoint && endpoint.authURL !== ''">
      <QRCode :value="endpoint.authURL" />
      <CopyValue :value="endpoint.authURL" :class="styles.qrCopy" />
    </template>
  </AppDialog>

  <AppDialog v-model="confirmingLogout" :title="t('Log out')">
    <div class="dialog-message">{{ t("Log out from this Tailscale network?") }}</div>
    <div class="row-actions dialog-actions">
      <AppButton @click="confirmingLogout = false">{{ t("Cancel") }}</AppButton>
      <AppButton variant="danger" @click="confirmLogout">{{ t("Log out") }}</AppButton>
    </div>
  </AppDialog>

  <SSHPromptDialog
    v-model="ssh.promptOpen.value"
    :peer="ssh.promptPeer.value"
    @cancel="ssh.cancelPrompt"
    @connect="onSshConnectConfirmed"
  />

  <TerminalOverlay
    v-if="ssh.mobileSession.value"
    :tag="ssh.activeTag.value"
    :initial-session="ssh.mobileSession.value"
    @close="ssh.closeMobileSession"
  />

  <input
    :ref="bindTaildropInput"
    :class="styles.fileInput"
    type="file"
    multiple
    @change="taildrop.onInputChange"
  />
</template>
