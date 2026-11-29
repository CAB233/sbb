<script setup lang="ts">
import { computed, ref, shallowRef, watchEffect, type ShallowRef } from "vue";
import { MiuixArrowPreference, MiuixCard, MiuixDivider, MiuixSmallTitle } from "miuix-vue";

import type {
  OpenConnectData,
  OpenVPNData,
  TailscaleData,
  UsbipData,
} from "../../api/daemon";
import { useStream, type StreamSnapshot, type StreamStore } from "../../api/stream";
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
  type IconName,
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

function useConditionalStream<T>(
  enabled: () => boolean,
  getStore: () => StreamStore<T>,
  fallback: () => T,
): Readonly<ShallowRef<StreamSnapshot<T>>> {
  const snapshot = shallowRef<StreamSnapshot<T>>({ phase: "connecting", data: fallback() });
  watchEffect((onCleanup) => {
    if (!enabled()) {
      snapshot.value = { phase: "connecting", data: fallback() };
      return;
    }
    const store = getStore();
    snapshot.value = store.getSnapshot();
    const unsubscribe = store.subscribe(() => {
      snapshot.value = store.getSnapshot();
    });
    onCleanup(unsubscribe);
  });
  return snapshot;
}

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

const tailscale = useConditionalStream<TailscaleData>(
  () => started.value,
  () => api.value.tailscale,
  () => ({ endpoints: [], loaded: false }),
);

const openConnect = useConditionalStream<OpenConnectData>(
  () => started.value && supportsVPN.value,
  () => api.value.openConnect,
  () => ({ endpoints: [], loaded: false }),
);

const openVPN = useConditionalStream<OpenVPNData>(
  () => started.value && supportsVPN.value,
  () => api.value.openVPN,
  () => ({ endpoints: [], loaded: false }),
);

const usbip = useConditionalStream<UsbipData>(
  () => started.value && supportsUsbip.value,
  () => api.value.usbip,
  () => ({ servers: [], loaded: false }),
);

const failedSends = useTaildropSendFailures(api);
const ssh = useTailscaleSSH();

interface EndpointRowItem {
  key: string;
  kind: "tailscale" | "openconnect" | "openvpn";
  icon: IconName;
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
      icon: "hub",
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
        icon: "route",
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
        icon: "route",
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
  started.value && supportsUsbip.value && usbip.value.data.loaded ? usbip.value.data.servers : [],
);

function hasFailedSend(endpointTag: string): boolean {
  return failedSends.value.some((session) => session.endpointTag === endpointTag);
}

function unreadFileCount(endpoint: TailscaleEndpointStatus): number {
  return supportsTaildrop.value ? endpoint.unreadFileCount : 0;
}

// Tailscale SSH context menu
const contextMenu = useContextMenu();
const contextEndpoint = shallowRef<TailscaleEndpointStatus | null>(null);
const contextSshPeers = computed(() =>
  contextEndpoint.value ? allPeers(contextEndpoint.value).filter(peerSSHAvailable) : [],
);

function onEndpointContextMenu(item: EndpointRowItem, event: MouseEvent) {
  if (!item.endpoint || allPeers(item.endpoint).filter(peerSSHAvailable).length === 0) {
    return;
  }
  contextEndpoint.value = item.endpoint;
  contextMenu.triggerAttrs.onContextmenu(event);
}

function onEndpointPointerDown(item: EndpointRowItem, event: PointerEvent) {
  if (!item.endpoint || allPeers(item.endpoint).filter(peerSSHAvailable).length === 0) {
    return;
  }
  contextEndpoint.value = item.endpoint;
  contextMenu.triggerAttrs.onPointerdown(event);
}

// Debug report unread counts
const crashUnreadCount = ref(0);
const oomUnreadCount = ref(0);
const powerUnreadCount = ref(0);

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
              @pointermove="contextMenu.triggerAttrs.onPointermove"
              @pointerup="contextMenu.triggerAttrs.onPointerup"
              @pointercancel="contextMenu.triggerAttrs.onPointercancel"
              @click.capture="contextMenu.triggerAttrs.onClickCapture"
            >
              <template #start>
                <AppIcon :name="item.icon" :size="18" :class="styles.statusIcon" />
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
                <AppIcon name="usb" :size="18" :class="styles.statusIcon" />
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
              <AppIcon name="network_check" :size="18" :class="styles.statusIcon" />
            </template>
          </MiuixArrowPreference>
          <MiuixDivider />
          <MiuixArrowPreference :title="t('STUN Test')" @click="navigate('tools/stun')">
            <template #start>
              <AppIcon name="swap_horiz" :size="18" :class="styles.statusIcon" />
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
              <AppIcon name="bug_report" :size="18" :class="styles.statusIcon" />
            </template>
            <template v-if="crashUnreadCount > 0" #end>
              <span class="nav-row-detail">{{ crashUnreadCount }}</span>
            </template>
          </MiuixArrowPreference>
          <MiuixDivider />
          <MiuixArrowPreference :title="t('OOM Report')" @click="navigate('tools/oom-reports')">
            <template #start>
              <AppIcon name="memory" :size="18" :class="styles.statusIcon" />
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
              <AppIcon name="bolt" :size="18" :class="styles.statusIcon" />
            </template>
            <template v-if="powerUnreadCount > 0" #end>
              <span class="nav-row-detail">{{ powerUnreadCount }}</span>
            </template>
          </MiuixArrowPreference>
        </MiuixCard>
      </section>
    </div>

    <ContextMenuPopover v-model:point="contextMenu.point.value">
      <template v-if="contextEndpoint && contextSshPeers.length === 1">
        <AppMenuItem
          icon="terminal"
          @select="ssh.connect(contextSshPeers[0], contextEndpoint.endpointTag)"
        >
          {{ t("Connect via SSH") }}
        </AppMenuItem>
      </template>
      <template v-else-if="contextEndpoint && contextSshPeers.length > 1">
        <AppMenuLabel :text="t('Connect via SSH')" />
        <AppMenuItem
          v-for="peer in contextSshPeers"
          :key="peer.stableID"
          @select="ssh.connect(peer, contextEndpoint.endpointTag)"
        >
          {{ peerDisplayName(peer) }}
        </AppMenuItem>
      </template>
    </ContextMenuPopover>

    <SSHPromptDialog
      v-model="ssh.promptOpen.value"
      :peer="ssh.promptPeer.value"
      @cancel="ssh.cancelPrompt"
      @connect="ssh.confirmPrompt"
    />

    <TerminalOverlay
      v-if="ssh.mobileSession.value"
      :tag="ssh.activeTag.value"
      :initial-session="ssh.mobileSession.value"
      @close="ssh.closeMobileSession"
    />
  </div>
</template>
