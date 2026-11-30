<script setup lang="ts">
import { computed, shallowRef, watchEffect } from "vue";
import { MiuixArrowPreference, MiuixCard, MiuixDivider, MiuixSmallTitle } from "miuix-vue";
import {
  Backup,
  Lock,
  MindMap,
  Replace,
  Report,
  ScreenMirroring,
  SearchDevice,
  Timer,
  type ExtendedIcon,
} from "miuix-vue/icons";

import { useStream } from "../../api/stream";
import { useSupportsCapability } from "../../app/capabilities";
import { navigate, useApi } from "../../app/context";
import { useLocalDesktopHost } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import PageHeader from "../../components/PageHeader.vue";
import {
  AppIcon,
  AppMenuItem,
  AppMenuLabel,
  Badge,
  ContextMenuPopover,
  useContextMenu,
} from "../../components/ui";
import {
  ServiceStatus_Type,
  type TailscaleEndpointStatus,
} from "../../gen/daemon/started_service_pb";
import { useTaildropSendFailures } from "../../lib/taildropSend";
import { allPeers, peerDisplayName, peerSSHAvailable } from "../../lib/tailscaleSSH";
import { useTailscaleSSH } from "../TailscaleSSHConnect";
import styles from "../TailscaleView.module.css";
import SSHPromptDialog from "./SSHPromptDialog.vue";
import TerminalOverlay from "./TerminalOverlay.vue";

const api = useApi();
const { t } = useI18n();
const localHost = useLocalDesktopHost();
const serviceStatus = useStream(() => api.value.serviceStatus);
const started = computed(
  () => serviceStatus.value.data.status?.status === ServiceStatus_Type.STARTED,
);

const supportsVPN = useSupportsCapability("openVpnAndOpenConnect");
const supportsUsbip = useSupportsCapability("usbip");
const supportsTaildrop = useSupportsCapability("taildrop");

const vpnEnabled = computed(() => started.value && supportsVPN.value);
const usbipEnabled = computed(() => started.value && supportsUsbip.value);

const tailscale = useStream(() => api.value.tailscale, {
  enabled: started,
  fallback: () => ({ endpoints: [], loaded: false }),
});

const openConnect = useStream(() => api.value.openConnect, {
  enabled: vpnEnabled,
  fallback: () => ({ endpoints: [], loaded: false }),
});

const openVPN = useStream(() => api.value.openVPN, {
  enabled: vpnEnabled,
  fallback: () => ({ endpoints: [], loaded: false }),
});

const usbip = useStream(() => api.value.usbip, {
  enabled: usbipEnabled,
  fallback: () => ({ servers: [], loaded: false }),
});

const failedSends = useTaildropSendFailures(api);
const {
  promptOpen: sshPromptOpen,
  promptPeer: sshPromptPeer,
  mobileSession: sshMobileSession,
  activeTag: sshActiveTag,
  connect: connectSsh,
  setPromptOpen: setSshPromptOpen,
  cancelPrompt: cancelSshPrompt,
  confirmPrompt: confirmSshPrompt,
  closeMobileSession: closeSshMobileSession,
} = useTailscaleSSH();

interface EndpointRowItem {
  key: string;
  kind: "tailscale" | "openconnect" | "openvpn";
  icon: ExtendedIcon;
  title: string;
  path: string;
  endpoint?: TailscaleEndpointStatus;
}

const endpointItems = computed<EndpointRowItem[]>(() => {
  if (!started.value) {
    return [];
  }
  const items: EndpointRowItem[] = [];
  const tsEndpoints = tailscale.value.data.loaded ? tailscale.value.data.endpoints : [];
  for (const endpoint of tsEndpoints) {
    items.push({
      key: `tailscale/${endpoint.endpointTag}`,
      kind: "tailscale",
      icon: MindMap,
      title:
        tsEndpoints.length > 1 && endpoint.endpointTag !== ""
          ? t("Tailscale: {tag}", { tag: endpoint.endpointTag })
          : "Tailscale",
      path: `tools/tailscale/${encodeURIComponent(endpoint.endpointTag)}`,
      endpoint,
    });
  }
  if (supportsVPN.value) {
    const ocEndpoints = openConnect.value.data.endpoints;
    for (const endpoint of ocEndpoints) {
      items.push({
        key: `openconnect/${endpoint.endpointTag}`,
        kind: "openconnect",
        icon: Lock,
        title:
          ocEndpoints.length > 1 && endpoint.endpointTag !== ""
            ? `OpenConnect: ${endpoint.endpointTag}`
            : "OpenConnect",
        path: `tools/openconnect/${encodeURIComponent(endpoint.endpointTag)}`,
      });
    }
    const ovpnEndpoints = openVPN.value.data.endpoints;
    for (const endpoint of ovpnEndpoints) {
      items.push({
        key: `openvpn/${endpoint.endpointTag}`,
        kind: "openvpn",
        icon: Lock,
        title:
          ovpnEndpoints.length > 1 && endpoint.endpointTag !== ""
            ? `OpenVPN: ${endpoint.endpointTag}`
            : "OpenVPN",
        path: `tools/openvpn/${encodeURIComponent(endpoint.endpointTag)}`,
      });
    }
  }
  return items;
});

const usbipServers = computed(() =>
  usbipEnabled.value && usbip.value.data.loaded ? usbip.value.data.servers : [],
);

function hasFailedSend(endpointTag: string): boolean {
  return failedSends.value.some((session) => session.endpointTag === endpointTag);
}

function unreadFileCount(endpoint: TailscaleEndpointStatus): number {
  return supportsTaildrop.value ? endpoint.unreadFileCount : 0;
}

// Tailscale SSH context menu
const {
  point: contextMenuPoint,
  close: closeContextMenu,
  triggerAttrs: contextMenuTriggerAttrs,
} = useContextMenu();
const contextEndpoint = shallowRef<TailscaleEndpointStatus | null>(null);
const contextSshPeers = computed(() =>
  contextEndpoint.value ? allPeers(contextEndpoint.value).filter(peerSSHAvailable) : [],
);

function onEndpointContextMenu(item: EndpointRowItem, event: MouseEvent) {
  if (!item.endpoint || allPeers(item.endpoint).filter(peerSSHAvailable).length === 0) {
    return;
  }
  contextEndpoint.value = item.endpoint;
  contextMenuTriggerAttrs.onContextmenu(event);
}

function onEndpointPointerDown(item: EndpointRowItem, event: PointerEvent) {
  if (!item.endpoint || allPeers(item.endpoint).filter(peerSSHAvailable).length === 0) {
    return;
  }
  contextEndpoint.value = item.endpoint;
  contextMenuTriggerAttrs.onPointerdown(event);
}

// Debug report unread counts
const crashUnreadCount = shallowRef(0);
const oomUnreadCount = shallowRef(0);
const powerUnreadCount = shallowRef(0);

watchEffect((onCleanup) => {
  const host = localHost.value;
  if (host === null) {
    crashUnreadCount.value = 0;
    oomUnreadCount.value = 0;
    powerUnreadCount.value = 0;
    return;
  }
  let stale = false;
  host.reports.crash
    .list()
    .then((reports) => {
      if (!stale) {
        crashUnreadCount.value = reports.filter((report) => !report.isRead).length;
      }
    })
    .catch(() => {});
  host.reports.oom
    .list()
    .then((reports) => {
      if (!stale) {
        oomUnreadCount.value = reports.filter((report) => !report.isRead).length;
      }
    })
    .catch(() => {});
  host.reports.power
    .list()
    .then((reports) => {
      if (!stale) {
        powerUnreadCount.value = reports.filter((report) => !report.isRead).length;
      }
    })
    .catch(() => {});
  onCleanup(() => {
    stale = true;
  });
});
</script>

<template>
  <div class="page">
    <PageHeader :title="t('Tools')" />

    <div class="settings-stack">
      <section v-if="endpointItems.length > 0" class="miuix-section">
        <MiuixSmallTitle :text="t('Endpoints')" />
        <MiuixCard>
          <template v-for="(item, index) in endpointItems" :key="item.key">
            <MiuixDivider v-if="index > 0" />
            <MiuixArrowPreference
              :title="item.title"
              @click="navigate(item.path)"
              @contextmenu="onEndpointContextMenu(item, $event)"
              @pointerdown="onEndpointPointerDown(item, $event)"
              @pointermove="contextMenuTriggerAttrs.onPointermove"
              @pointerup="contextMenuTriggerAttrs.onPointerup"
              @pointercancel="contextMenuTriggerAttrs.onPointercancel"
              @click.capture="contextMenuTriggerAttrs.onClickCapture"
            >
              <template #start>
                <AppIcon :icon="item.icon" :size="20" :class="styles.statusIcon" />
              </template>
              <template v-if="item.endpoint" #end>
                <Badge v-if="hasFailedSend(item.endpoint.endpointTag)" tone="danger">!</Badge>
                <Badge v-else-if="unreadFileCount(item.endpoint) > 0" tone="accent">
                  {{ unreadFileCount(item.endpoint) }}
                </Badge>
              </template>
            </MiuixArrowPreference>
          </template>
        </MiuixCard>
      </section>

      <section v-if="usbipServers.length > 0" class="miuix-section">
        <MiuixSmallTitle :text="t('Services')" />
        <MiuixCard>
          <template v-for="(server, index) in usbipServers" :key="server.serverTag">
            <MiuixDivider v-if="index > 0" />
            <MiuixArrowPreference
              :title="
                usbipServers.length > 1 && server.serverTag !== ''
                  ? t('USB/IP: {tag}', { tag: server.serverTag })
                  : 'USB/IP'
              "
              @click="navigate(`tools/usbip/${encodeURIComponent(server.serverTag)}`)"
            >
              <template #start>
                <AppIcon :icon="ScreenMirroring" :size="20" :class="styles.statusIcon" />
              </template>
            </MiuixArrowPreference>
          </template>
        </MiuixCard>
      </section>

      <section class="miuix-section">
        <MiuixSmallTitle :text="t('Network')" />
        <MiuixCard>
          <MiuixArrowPreference
            :title="t('Network Quality')"
            @click="navigate('tools/network-quality')"
          >
            <template #start>
              <AppIcon :icon="SearchDevice" :size="20" :class="styles.statusIcon" />
            </template>
          </MiuixArrowPreference>
          <MiuixDivider />
          <MiuixArrowPreference :title="t('STUN Test')" @click="navigate('tools/stun')">
            <template #start>
              <AppIcon :icon="Replace" :size="20" :class="styles.statusIcon" />
            </template>
          </MiuixArrowPreference>
        </MiuixCard>
      </section>

      <section v-if="localHost !== null" class="miuix-section">
        <MiuixSmallTitle :text="t('Debug')" />
        <MiuixCard>
          <MiuixArrowPreference
            :title="t('Crash Report')"
            @click="navigate('tools/crash-reports')"
          >
            <template #start>
              <AppIcon :icon="Report" :size="20" :class="styles.statusIcon" />
            </template>
            <template v-if="crashUnreadCount > 0" #end>
              <span class="nav-row-detail">{{ crashUnreadCount }}</span>
            </template>
          </MiuixArrowPreference>
          <MiuixDivider />
          <MiuixArrowPreference :title="t('OOM Report')" @click="navigate('tools/oom-reports')">
            <template #start>
              <AppIcon :icon="Backup" :size="20" :class="styles.statusIcon" />
            </template>
            <template v-if="oomUnreadCount > 0" #end>
              <span class="nav-row-detail">{{ oomUnreadCount }}</span>
            </template>
          </MiuixArrowPreference>
          <MiuixDivider />
          <MiuixArrowPreference
            :title="t('Power Report')"
            @click="navigate('tools/power-reports')"
          >
            <template #start>
              <AppIcon :icon="Timer" :size="20" :class="styles.statusIcon" />
            </template>
            <template v-if="powerUnreadCount > 0" #end>
              <span class="nav-row-detail">{{ powerUnreadCount }}</span>
            </template>
          </MiuixArrowPreference>
        </MiuixCard>
      </section>
    </div>

    <ContextMenuPopover :point="contextMenuPoint" @close="closeContextMenu">
      <template v-if="contextEndpoint && contextSshPeers.length === 1">
        <AppMenuItem
          icon="terminal"
          @select="connectSsh(contextSshPeers[0], contextEndpoint.endpointTag)"
        >
          {{ t("Connect via SSH") }}
        </AppMenuItem>
      </template>
      <template v-else-if="contextEndpoint && contextSshPeers.length > 1">
        <AppMenuLabel :text="t('Connect via SSH')" />
        <AppMenuItem
          v-for="peer in contextSshPeers"
          :key="peer.stableID"
          @select="connectSsh(peer, contextEndpoint.endpointTag)"
        >
          {{ peerDisplayName(peer) }}
        </AppMenuItem>
      </template>
    </ContextMenuPopover>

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
  </div>
</template>
