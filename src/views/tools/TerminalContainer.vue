<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";

import { useStream } from "../../api/stream";
import { useApi } from "../../app/context";
import { useDesktopHost } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import {
  AppIcon,
  AppIconButton,
  AppMenu,
  AppMenuItem,
  AppSubMenu,
  EmptyState,
} from "../../components/ui";
import {
  allPeers,
  buildSSHSession,
  loadSSHPrefs,
  peerDisplayName,
  peerSSHAddress,
  peerSSHAvailable,
  SSH_DEFAULT_TERMINAL_TYPE,
  SSH_DEFAULT_USERNAME,
  sshSessionPath,
  type SSHSessionOptions,
} from "../../lib/tailscaleSSH";
import styles from "../TerminalView.module.css";
import TerminalSession from "./TerminalSession.vue";

defineOptions({ inheritAttrs: false });

interface ManagedSession {
  id: number;
  options: SSHSessionOptions;
  title: string;
  statusLine: string | null;
}

function sessionDisplayTitle(session: ManagedSession): string {
  const remote = session.title.trim();
  return remote !== "" ? remote : `${session.options.username}@${session.options.peerName}`;
}

const {
  tag,
  initialSession,
  closable = false,
  setWindowTitle = false,
  peerId,
} = defineProps<{
  tag: string;
  initialSession: SSHSessionOptions;
  closable?: boolean;
  setWindowTitle?: boolean;
  peerId?: string;
}>();

const emit = defineEmits<{
  close: [];
}>();

const api = useApi();
const desktop = useDesktopHost();
const { t } = useI18n();
const tailscale = useStream(() => api.value.tailscale);

let nextId = 1;
const sessions = shallowRef<ManagedSession[]>([
  { id: 1, options: initialSession, title: "", statusLine: null },
]);
const activeID = shallowRef(1);
const pendingTimers = new Set<number>();

onBeforeUnmount(() => {
  for (const timer of pendingTimers) {
    window.clearTimeout(timer);
  }
  pendingTimers.clear();
});

const active = computed(() => sessions.value.find((session) => session.id === activeID.value));
const activeTitle = computed(() => (active.value ? sessionDisplayTitle(active.value) : "SSH"));

watch(
  () => [setWindowTitle, activeTitle.value] as const,
  ([shouldSet, title]) => {
    if (shouldSet) {
      document.title = title;
    }
  },
  { immediate: true },
);

watch(
  () => sessions.value.length,
  (count) => {
    if (count > 0) {
      return;
    }
    if (closable) {
      emit("close");
    } else if (desktop.value && setWindowTitle) {
      desktop.value.terminal.closeWindow();
    } else {
      window.close();
    }
  },
);

function addSession(options: SSHSessionOptions) {
  const id = ++nextId;
  sessions.value = [...sessions.value, { id, options, title: "", statusLine: null }];
  activeID.value = id;
}

function updateSession(id: number, patch: Partial<ManagedSession>) {
  sessions.value = sessions.value.map((session) =>
    session.id === id ? { ...session, ...patch } : session,
  );
}

const endpoint = computed(() =>
  tailscale.value.data.endpoints.find((entry) => entry.endpointTag === tag),
);

const rememberedPeers = computed(() => {
  const prefs = loadSSHPrefs();
  const activeAddress = active.value?.options.peerAddress;
  return allPeers(endpoint.value).filter(
    (peer) =>
      prefs[peer.stableID]?.remember &&
      peerSSHAvailable(peer) &&
      peerSSHAddress(peer) !== activeAddress,
  );
});

function duplicateSession() {
  if (active.value) {
    addSession({ ...active.value.options });
  }
}

function openRememberedPeer(stableID: string) {
  const peer = allPeers(endpoint.value).find((entry) => entry.stableID === stableID);
  if (!peer) {
    return;
  }
  const peerPrefs = loadSSHPrefs()[peer.stableID];
  addSession(
    buildSSHSession(
      tag,
      peer,
      peerPrefs?.username ?? SSH_DEFAULT_USERNAME,
      peerPrefs?.terminalType ?? SSH_DEFAULT_TERMINAL_TYPE,
    ),
  );
}

const standalone = computed(() => setWindowTitle === true);
const windowChrome = computed(() => desktop.value !== null && standalone.value);

function openSessionWindow(stableID: string, username: string, terminalType: string) {
  const path = sshSessionPath(tag, stableID, username, terminalType);
  if (desktop.value) {
    desktop.value.terminal.openWindow(path);
    return;
  }
  const url = new URL(location.href);
  url.hash = `#/${path}`;
  window.open(url.toString(), "_blank", "width=960,height=640");
}

function openRememberedPeerWindow(stableID: string) {
  const peerPrefs = loadSSHPrefs()[stableID];
  openSessionWindow(
    stableID,
    peerPrefs?.username ?? SSH_DEFAULT_USERNAME,
    peerPrefs?.terminalType ?? SSH_DEFAULT_TERMINAL_TYPE,
  );
}

function onSessionExit(sessionId: number, clean: boolean) {
  if (!clean) {
    return;
  }
  const timer = window.setTimeout(() => {
    pendingTimers.delete(timer);
    const remaining = sessions.value.filter((entry) => entry.id !== sessionId);
    if (activeID.value === sessionId) {
      activeID.value = remaining[remaining.length - 1]?.id ?? 0;
    }
    sessions.value = remaining;
  }, 1000);
  pendingTimers.add(timer);
}
</script>

<template>
  <div class="page-header" :class="windowChrome && styles.windowHeader">
    <AppIconButton v-if="closable" :title="t('Close')" @click="emit('close')">
      <AppIcon name="close" :size="18" />
    </AppIconButton>
    <h1 class="page-title">{{ activeTitle }}</h1>
    <div class="actions">
      <span v-if="active?.statusLine" class="hint">{{ active.statusLine }}</span>
      <template v-if="sessions.length > 0">
        <AppMenu v-if="standalone" icon="add" :title="t('New Session')">
          <AppMenuItem
            v-if="peerId !== undefined"
            icon="content_copy"
            @select="
              openSessionWindow(peerId, initialSession.username, initialSession.terminalType)
            "
          >
            {{ initialSession.peerName }}
          </AppMenuItem>
          <AppMenuItem
            v-for="peer in rememberedPeers"
            :key="peer.stableID"
            @select="openRememberedPeerWindow(peer.stableID)"
          >
            {{ peerDisplayName(peer) }}
          </AppMenuItem>
        </AppMenu>

        <AppMenu v-else>
          <AppMenuItem v-if="rememberedPeers.length === 0" icon="add" @select="duplicateSession">
            {{ t("New Session") }}
          </AppMenuItem>
          <AppSubMenu v-else :label="t('New Session')" icon="add">
            <AppMenuItem v-if="active" icon="content_copy" @select="duplicateSession">
              {{ active.options.peerName }}
            </AppMenuItem>
            <AppMenuItem
              v-for="peer in rememberedPeers"
              :key="peer.stableID"
              @select="openRememberedPeer(peer.stableID)"
            >
              {{ peerDisplayName(peer) }}
            </AppMenuItem>
          </AppSubMenu>
          <div class="menu-divider" />
          <AppMenuItem
            v-for="session in sessions"
            :key="session.id"
            :checked="session.id === activeID"
            @select="activeID = session.id"
          >
            {{ sessionDisplayTitle(session) }}
          </AppMenuItem>
        </AppMenu>
      </template>
    </div>
  </div>

  <EmptyState v-if="sessions.length === 0" icon="terminal">
    {{ t("Session closed") }}
  </EmptyState>

  <TerminalSession
    v-for="session in sessions"
    :key="session.id"
    :session="session.options"
    :active="session.id === activeID"
    @status-line="updateSession(session.id, { statusLine: $event })"
    @title-change="updateSession(session.id, { title: $event })"
    @exit="onSessionExit(session.id, $event)"
  />
</template>
