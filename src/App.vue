<script lang="ts">
export type { Route } from "./app/router";
</script>

<script setup lang="ts">
import "miuix-vue/style.css";
import "./styles/globals.css";
import "./styles/shared.css";

import { computed, onBeforeUnmount, onMounted, shallowRef, watch, watchEffect } from "vue";
import { Folder, GridView, Link, Notes, Settings, Tune } from "miuix-vue/icons";

import {
  loadServersState,
  saveServersState,
  serverDisplayName,
  type Server,
  type ServersState,
} from "./api/config";
import { DaemonApi, type ServerInfo } from "./api/daemon";
import { formatDateTime, formatUptime } from "./api/format";
import { isTerminalCode, useStream, type StreamStore } from "./api/stream";
import { makeCapabilities, provideCapabilities } from "./app/capabilities";
import {
  applyAccent,
  applyTheme,
  loadAccentPreference,
  loadThemePreference,
  navigate,
  provideApi,
  saveAccentPreference,
  saveThemePreference,
  useIsMobile,
  useNow,
  watchSystemTheme,
  type AccentPreference,
  type ThemePreference,
} from "./app/context";
import {
  provideDesktopHost,
  provideDesktopLocal,
  type DaemonConnectionState,
  type DesktopHost,
} from "./app/desktop";
import { showError } from "./app/errorStore";
import { RECONNECT_GRACE_MS } from "./app/hooks";
import { provideI18n } from "./app/i18n";
import { stepNavDestination, type NavStep } from "./app/navGestures";
import {
  isLocalReportsPage,
  isStartedOnlyToolsSubpage,
  isTopLevelPage,
  routeTitle,
  useHashRoute,
  type NavDestination,
  type TopLevelPage,
} from "./app/router";
import DesktopRemoteControls from "./components/DesktopRemoteControls.vue";
import DesktopServerPicker from "./components/DesktopServerPicker.vue";
import DesktopServiceControls from "./components/DesktopServiceControls.vue";
import DesktopToolbar from "./components/DesktopToolbar.vue";
import ToolbarSlotsProvider from "./components/ToolbarSlotsProvider.vue";
import AppSidebar from "./components/shell/AppSidebar.vue";
import GlobalOverlays from "./components/shell/GlobalOverlays.vue";
import MobileNavBar from "./components/shell/MobileNavBar.vue";
import MobileTopBar from "./components/shell/MobileTopBar.vue";
import RouteContent from "./components/shell/RouteContent.vue";
import { AppSpinner, Brand } from "./components/ui";
import { ServiceStatus_Type } from "./gen/daemon/started_service_pb";
import { loadStoredString, saveStoredString } from "./lib/storage";
import ConnectionErrorView from "./views/ConnectionErrorView.vue";
import DesktopSetupView from "./views/DesktopSetupView.vue";
import {
  ImportProfileFileDialog,
  ImportRemoteProfileDialog,
  ProfileContentWindow,
} from "./views/ProfileViews";
import SetupView from "./views/SetupView.vue";
import { TaildropSendRequestDialog } from "./views/TaildropView";
import { TailscaleSSHView } from "./views/TerminalView";
import { UpdatesGate } from "./views/UpdateViews";
import styles from "./App.module.css";

defineOptions({ inheritAttrs: false });

const DESKTOP_LOCAL_SERVER: Server = { id: "local", name: "sing-box", url: "", secret: "" };
const DESKTOP_ACTIVE_KEY = "desktop-active-server";

const props = defineProps<{
  desktop?: DesktopHost;
}>();

const desktop = computed<DesktopHost | null>(() => props.desktop ?? null);

// Root context providers
const { t, language } = provideI18n();
provideDesktopHost(desktop);

const isMobile = useIsMobile();
const now = useNow();
const route = useHashRoute();

// Global app preferences
const serversState = shallowRef<ServersState>(
  desktop.value === null ? loadServersState() : { servers: [], activeId: null },
);
const serversReady = shallowRef(desktop.value === null);
const theme = shallowRef<ThemePreference>(loadThemePreference());
const accent = shallowRef<AccentPreference>(loadAccentPreference());

let unwatchSystemTheme: (() => void) | null = null;

onMounted(() => {
  unwatchSystemTheme = watchSystemTheme(() => loadThemePreference());
});

onBeforeUnmount(() => {
  unwatchSystemTheme?.();
});

watch(theme, (next) => applyTheme(next), { immediate: true });
watch(accent, (next) => applyAccent(next), { immediate: true });

watch(
  desktop,
  (host, _prev, onCleanup) => {
    if (host === null) {
      serversReady.value = true;
      return;
    }
    document.body.dataset.platform = host.platform;
    serversReady.value = false;
    let stale = false;
    void host.servers
      .load()
      .then((storedState) => {
        if (!stale) {
          serversReady.value = true;
          serversState.value = storedState;
        }
      })
      .catch(showError);
    onCleanup(() => {
      stale = true;
    });
  },
  { immediate: true },
);

function updateServers(next: ServersState) {
  if (desktop.value === null) {
    saveServersState(next);
  } else {
    if (!serversReady.value) {
      showError(new Error("Server storage is not available"));
      return;
    }
    void desktop.value.servers.save(next).catch(showError);
  }
  serversState.value = next;
}

function updateTheme(next: ThemePreference) {
  saveThemePreference(next);
  theme.value = next;
}

function updateAccent(next: AccentPreference) {
  saveAccentPreference(next);
  accent.value = next;
}

// Desktop daemon connection & server selection
const desktopConnection = shallowRef<DaemonConnectionState>({ phase: "connecting" });
const connectionResolvedOnce = shallowRef(false);
const desktopActiveId = shallowRef<string>(
  loadStoredString(DESKTOP_ACTIVE_KEY) ?? DESKTOP_LOCAL_SERVER.id,
);

watch(
  desktop,
  (host, _prev, onCleanup) => {
    if (host === null) {
      return;
    }
    desktopConnection.value = { phase: "connecting" };
    let stale = false;
    let pushed = false;
    const unsubscribe = host.daemon.onStateChanged((value) => {
      pushed = true;
      desktopConnection.value = value;
      if (value.phase !== "connecting") {
        connectionResolvedOnce.value = true;
      }
    });
    host.daemon
      .getState()
      .then((value) => {
        if (!stale && !pushed) {
          desktopConnection.value = value;
          if (value.phase !== "connecting") {
            connectionResolvedOnce.value = true;
          }
        }
      })
      .catch(() => {});
    onCleanup(() => {
      stale = true;
      unsubscribe();
    });
  },
  { immediate: true },
);

const connectionHasResolved = computed(
  () => desktopConnection.value.phase !== "connecting" || connectionResolvedOnce.value,
);

function selectDesktopServer(id: string) {
  saveStoredString(DESKTOP_ACTIVE_KEY, id);
  desktopActiveId.value = id;
}

watch(
  () => [desktop.value, desktopActiveId.value, serversState.value.servers] as const,
  ([host, activeId, servers]) => {
    if (
      host !== null &&
      activeId !== DESKTOP_LOCAL_SERVER.id &&
      !servers.some((server) => server.id === activeId)
    ) {
      saveStoredString(DESKTOP_ACTIVE_KEY, DESKTOP_LOCAL_SERVER.id);
      desktopActiveId.value = DESKTOP_LOCAL_SERVER.id;
    }
  },
);

const desktopActiveServer = computed<Server>(
  () =>
    serversState.value.servers.find((server) => server.id === desktopActiveId.value) ??
    DESKTOP_LOCAL_SERVER,
);

const isDesktopLocal = computed(
  () => desktop.value !== null && desktopActiveServer.value.id === DESKTOP_LOCAL_SERVER.id,
);

const localHost = computed<DesktopHost | null>(() =>
  isDesktopLocal.value ? desktop.value : null,
);

// Web active server
const webActiveServer = computed<Server | null>(
  () =>
    serversState.value.servers.find((server) => server.id === serversState.value.activeId) ?? null,
);

watch(
  [desktop, webActiveServer],
  ([host, server]) => {
    if (host === null && server === null && location.hash !== "") {
      history.replaceState(null, "", location.pathname + location.search);
    }
  },
  { immediate: true },
);

function createWebServer(server: Server) {
  updateServers({
    servers: [...serversState.value.servers, server],
    activeId: server.id,
  });
  navigate("overview");
}

function exitRemote(alert?: string) {
  selectDesktopServer(DESKTOP_LOCAL_SERVER.id);
  if (alert !== undefined) {
    showError(alert);
  }
}

// Active view mode
type AppMode = "profile-editor" | "desktop-connecting" | "desktop-setup" | "web-setup" | "shell";

const mode = computed<AppMode>(() => {
  if (desktop.value !== null) {
    if (route.value.page === "profile-editor") {
      return "profile-editor";
    }
    if (isDesktopLocal.value && desktopConnection.value.phase !== "connected") {
      return connectionHasResolved.value ? "desktop-setup" : "desktop-connecting";
    }
    return "shell";
  }
  return webActiveServer.value === null ? "web-setup" : "shell";
});

// Shell API & Context provision
const generation = shallowRef(0);
const activeServer = computed<Server | null>(() => {
  if (mode.value !== "shell") {
    return null;
  }
  return desktop.value !== null ? desktopActiveServer.value : webActiveServer.value;
});

const activeApi = computed<DaemonApi | null>(() => {
  void generation.value;
  const server = activeServer.value;
  if (server === null) {
    return null;
  }
  if (desktop.value !== null && isDesktopLocal.value) {
    return new DaemonApi(server, language.value, desktop.value.transport);
  }
  return new DaemonApi(server, language.value);
});

const shellKey = computed(() =>
  activeServer.value !== null ? `${activeServer.value.id}:${generation.value}` : "none",
);

provideDesktopLocal(isDesktopLocal);
provideApi(() => activeApi.value!);

// Core streams (conditionally subscribed via unified useStream)
const serviceStatus = useStream(() => activeApi.value?.serviceStatus ?? null, {
  enabled: () => activeApi.value !== null,
  fallback: () => ({ status: null }),
});

const groups = useStream(() => activeApi.value?.groups ?? null, {
  enabled: () => activeApi.value !== null,
  fallback: () => ({ loaded: false, groups: [] }),
});

// Reconnect streams when resuming from background or coming back online
watchEffect((onCleanup) => {
  const api = activeApi.value;
  if (api === null) {
    return;
  }
  const kick = () => {
    if (!document.hidden) {
      api.reconnectNow();
    }
  };
  document.addEventListener("visibilitychange", kick);
  window.addEventListener("pageshow", kick);
  window.addEventListener("online", kick);
  onCleanup(() => {
    document.removeEventListener("visibilitychange", kick);
    window.removeEventListener("pageshow", kick);
    window.removeEventListener("online", kick);
  });
});

// Fatal service status error reporting
const serviceStatusType = computed(() => serviceStatus.value.data.status?.status);
const fatalError = computed<string | null>(() =>
  serviceStatusType.value === ServiceStatus_Type.FATAL
    ? serviceStatus.value.data.status?.errorMessage || t("Service failed to start")
    : null,
);
let reportedFatalError: string | null = null;

watch(activeApi, () => {
  reportedFatalError = null;
});

watch(
  fatalError,
  (next) => {
    if (next === null) {
      reportedFatalError = null;
      return;
    }
    if (reportedFatalError !== next) {
      reportedFatalError = next;
      showError(next);
    }
  },
  { immediate: true },
);

// Stream outage detection (web ConnectionErrorView) — resets cleanly per activeApi
const outageError = shallowRef<string | null>(null);
let outageLastError = "";
let outageTimer: number | null = null;

function cancelOutageTimer() {
  if (outageTimer !== null) {
    clearTimeout(outageTimer);
    outageTimer = null;
  }
}

watch(activeApi, () => {
  cancelOutageTimer();
  outageError.value = null;
  outageLastError = "";
});

onBeforeUnmount(cancelOutageTimer);

const immediateOutage = computed(
  () =>
    isTerminalCode(serviceStatus.value.errorCode) || serviceStatus.value.data.status === null,
);

watchEffect(() => {
  if (activeApi.value === null) {
    cancelOutageTimer();
    outageError.value = null;
    return;
  }
  const current = serviceStatus.value;
  if (current.phase === "active") {
    cancelOutageTimer();
    if (outageError.value !== null) {
      outageError.value = null;
    }
  } else if (current.phase === "error") {
    outageLastError = current.error ?? "";
    if (immediateOutage.value) {
      cancelOutageTimer();
    } else if (outageTimer === null) {
      outageTimer = window.setTimeout(() => {
        outageTimer = null;
        outageError.value = outageLastError;
      }, RECONNECT_GRACE_MS);
    }
  }
});

const lostError = computed<string | null>(() => {
  if (activeApi.value === null) {
    return null;
  }
  const current = serviceStatus.value;
  return current.phase === "error" && immediateOutage.value
    ? (current.error ?? "")
    : outageError.value;
});

// Remote desktop session monitor — resets hadConnected cleanly per activeApi
let remoteHadConnected = false;

watch(activeApi, () => {
  remoteHadConnected = false;
});

watch(
  () => {
    const monitoring = desktop.value !== null && !isDesktopLocal.value && activeApi.value !== null;
    return [
      monitoring,
      monitoring ? serviceStatus.value.phase : null,
      monitoring ? (serviceStatus.value.error ?? "") : "",
    ] as const;
  },
  ([monitoring, phase, errorMessage]) => {
    if (!monitoring) {
      remoteHadConnected = false;
      return;
    }
    if (phase === "active") {
      remoteHadConnected = true;
    } else if (phase === "error" && activeServer.value !== null) {
      const serverName = serverDisplayName(activeServer.value);
      const alert =
        t(
          remoteHadConnected
            ? "Disconnected from remote server {name}"
            : "Failed to connect to remote server {name}",
          { name: serverName },
        ) + (errorMessage !== "" ? `\n${errorMessage}` : "");
      exitRemote(alert);
    }
  },
  { immediate: true },
);

// Server info & capabilities (resets per activeApi)
const reachable = computed(() => serviceStatus.value.phase === "active");
const serverInfo = shallowRef<ServerInfo | null>(null);

watch(activeApi, () => {
  serverInfo.value = null;
});

watch(
  [activeApi, reachable],
  ([api, isReachable], _prev, onCleanup) => {
    if (api === null || !isReachable || serverInfo.value !== null) {
      return;
    }
    let stale = false;
    api
      .serverInfo()
      .then((info) => {
        if (!stale) {
          serverInfo.value = info;
        }
      })
      .catch(() => {});
    onCleanup(() => {
      stale = true;
    });
  },
  { immediate: true },
);

const capabilities = computed(() => makeCapabilities(serverInfo.value?.apiVersion ?? null));
provideCapabilities(capabilities);

// Route visibility guards
const started = computed(() => serviceStatusType.value === ServiceStatus_Type.STARTED);
const hasGroups = computed(
  () => started.value && groups.value.data.loaded && groups.value.data.groups.length > 0,
);
const known = computed(
  () => serviceStatus.value.phase !== "connecting" || serviceStatus.value.data.status !== null,
);
const groupsKnown = computed(
  () => groups.value.data.loaded || groups.value.phase === "error",
);

watchEffect(() => {
  if (mode.value !== "shell" || !known.value) {
    return;
  }
  const currentRoute = route.value;
  const caps = capabilities.value;
  const invisible =
    (currentRoute.page === "groups" &&
      (!started.value || (groupsKnown.value && !hasGroups.value))) ||
    (currentRoute.page === "connections" && !started.value) ||
    (isStartedOnlyToolsSubpage(currentRoute.page) && !started.value) ||
    (currentRoute.page === "tools/usbip" && caps.ready && !caps.supports("usbip")) ||
    (currentRoute.page === "tools/tailscale/taildrop" &&
      caps.ready &&
      !caps.supports("taildrop")) ||
    ((currentRoute.page === "tools/openconnect" || currentRoute.page === "tools/openvpn") &&
      caps.ready &&
      !caps.supports("openVpnAndOpenConnect")) ||
    (isLocalReportsPage(currentRoute.page) && localHost.value === null);

  if (invisible) {
    navigate(
      isStartedOnlyToolsSubpage(currentRoute.page) || isLocalReportsPage(currentRoute.page)
        ? "tools"
        : "overview",
    );
  }
});

// Desktop endpoint toolbar title (lazy subscription only on endpoint detail routes)
const endpointCount = shallowRef(0);

watchEffect((onCleanup) => {
  const api = activeApi.value;
  const currentRoute = route.value;
  if (desktop.value === null || api === null) {
    endpointCount.value = 0;
    return;
  }
  const subscribeCount = <T,>(store: StreamStore<T>, readCount: (data: T) => number) => {
    const update = () => {
      endpointCount.value = readCount(store.getSnapshot().data);
    };
    update();
    onCleanup(store.subscribe(update));
  };
  if (currentRoute.page === "tools/tailscale") {
    subscribeCount(api.tailscale, (data) => data.endpoints.length);
  } else if (currentRoute.page === "tools/usbip") {
    subscribeCount(api.usbip, (data) => data.servers.length);
  } else if (currentRoute.page === "tools/openconnect") {
    subscribeCount(api.openConnect, (data) => data.endpoints.length);
  } else if (currentRoute.page === "tools/openvpn") {
    subscribeCount(api.openVPN, (data) => data.endpoints.length);
  } else {
    endpointCount.value = 0;
  }
});

const desktopToolbarTitle = computed(() => {
  const currentRoute = route.value;
  if (currentRoute.page === "tools/tailscale") {
    return endpointCount.value > 1 && currentRoute.tag !== ""
      ? t("Tailscale: {tag}", { tag: currentRoute.tag })
      : "Tailscale";
  }
  if (currentRoute.page === "tools/usbip") {
    return endpointCount.value > 1 && currentRoute.tag !== ""
      ? t("USB/IP: {tag}", { tag: currentRoute.tag })
      : "USB/IP";
  }
  if (currentRoute.page === "tools/openconnect") {
    return endpointCount.value > 1 && currentRoute.tag !== ""
      ? `OpenConnect: ${currentRoute.tag}`
      : "OpenConnect";
  }
  if (currentRoute.page === "tools/openvpn") {
    return endpointCount.value > 1 && currentRoute.tag !== ""
      ? `OpenVPN: ${currentRoute.tag}`
      : "OpenVPN";
  }
  return routeTitle(currentRoute, t, language.value);
});

// Desktop toolbar teleport slots
const leadSlot = shallowRef<HTMLElement | null>(null);
const endSlot = shallowRef<HTMLElement | null>(null);

// Navigation destinations
const showTaildropBadge = computed(
  () => started.value && capabilities.value.supports("taildrop"),
);

const navDestinations = computed<NavDestination[]>(() => {
  const page = route.value.page;
  const items: NavDestination[] = [];
  if (desktop.value !== null) {
    if (started.value) {
      items.push({
        page: "overview",
        label: t("Overview"),
        icon: GridView,
        active: page === "overview",
      });
      if (hasGroups.value) {
        items.push({
          page: "groups",
          label: t("Groups"),
          icon: Folder,
          active: page === "groups",
        });
      }
      items.push({
        page: "connections",
        label: t("Connections"),
        icon: Link,
        active: page === "connections",
      });
    } else {
      items.push({
        page: "overview",
        label: t("Dashboard"),
        icon: GridView,
        active: page === "overview",
      });
    }
  } else {
    items.push({
      page: "overview",
      label: t("Overview"),
      icon: GridView,
      active: page === "overview",
    });
    if (hasGroups.value) {
      items.push({
        page: "groups",
        label: t("Groups"),
        icon: Folder,
        active: page === "groups",
      });
    }
    if (started.value) {
      items.push({
        page: "connections",
        label: t("Connections"),
        icon: Link,
        active: page === "connections",
      });
    }
  }

  items.push(
    {
      page: "logs",
      label: t("Logs"),
      icon: Notes,
      active: page === "logs",
    },
    {
      page: "tools",
      label: t("Tools"),
      icon: Tune,
      active: page.startsWith("tools"),
      showTaildropBadge: showTaildropBadge.value,
    },
    {
      page: "settings",
      label: t("Settings"),
      icon: Settings,
      active: page.startsWith("settings"),
    },
  );
  return items;
});

const showMobileBottomNav = computed(
  () => desktop.value === null && isMobile.value && isTopLevelPage(route.value.page),
);

const mobileSwipeNeighbors = computed<{
  prev: TopLevelPage | null;
  next: TopLevelPage | null;
}>(() => {
  if (!showMobileBottomNav.value) {
    return { prev: null, next: null };
  }
  const prev = stepNavDestination(navDestinations.value, -1)?.page ?? null;
  const next = stepNavDestination(navDestinations.value, 1)?.page ?? null;
  return {
    prev: prev !== null && isTopLevelPage(prev) ? prev : null,
    next: next !== null && isTopLevelPage(next) ? next : null,
  };
});

function stepTopLevelRoute(step: NavStep) {
  const next = stepNavDestination(navDestinations.value, step);
  if (next) {
    navigate(next.page);
  }
}

// Web uptime (shared by AppSidebar & MobileTopBar)
const startedAt = shallowRef<number | null>(null);

watch(
  [activeApi, started, desktop],
  ([api, isStarted, host], _prev, onCleanup) => {
    startedAt.value = null;
    if (host !== null || api === null || !isStarted) {
      return;
    }
    let stale = false;
    api
      .getStartedAt()
      .then((value) => {
        if (!stale) {
          startedAt.value = value;
        }
      })
      .catch(() => {});
    onCleanup(() => {
      stale = true;
    });
  },
  { immediate: true },
);

const uptimeText = computed(() =>
  startedAt.value !== null ? formatUptime(startedAt.value, now.value) : null,
);

const uptimeTitle = computed(() =>
  startedAt.value !== null
    ? `${t("Uptime")} — ${formatDateTime(startedAt.value, language.value)}`
    : "",
);

function selectWebServer(id: string) {
  if (id !== serversState.value.activeId) {
    updateServers({ ...serversState.value, activeId: id });
  }
}

function openManageServers() {
  navigate("settings/servers");
}

function retryShell() {
  generation.value += 1;
}

// Shell sub-view checks
const showWebConnectionError = computed(
  () => mode.value === "shell" && desktop.value === null && lostError.value !== null,
);
const showInitialConnecting = computed(
  () =>
    mode.value === "shell" &&
    !showWebConnectionError.value &&
    serviceStatus.value.data.status === null,
);
const showTailscaleSSH = computed(
  () =>
    mode.value === "shell" &&
    !showWebConnectionError.value &&
    !showInitialConnecting.value &&
    route.value.page === "tools/tailscale/ssh",
);
</script>

<template>
  <!-- Desktop standalone Profile Content Editor window -->
  <ProfileContentWindow
    v-if="mode === 'profile-editor' && desktop !== null && route.page === 'profile-editor'"
    :host="desktop"
    :profile-id="route.profileId"
    :read-only="route.readOnly"
  />

  <!-- Desktop initial daemon connection splash -->
  <div
    v-else-if="mode === 'desktop-connecting'"
    :class="styles.desktopRoot"
  >
    <div :class="styles.desktopConnectingView">
      <AppSpinner
        :class="styles.connectingSpinner"
        :size="22"
      />
    </div>
  </div>

  <!-- Desktop daemon setup / repair view -->
  <div
    v-else-if="mode === 'desktop-setup' && desktop !== null"
    :class="styles.desktopRoot"
  >
    <DesktopToolbar window>
      <template #picker>
        <DesktopServerPicker
          :servers-state="serversState"
          :local-server-id="DESKTOP_LOCAL_SERVER.id"
          :active-id="desktopActiveServer.id"
          @select="selectDesktopServer"
        />
      </template>
    </DesktopToolbar>
    <DesktopSetupView
      :host="desktop"
      :state="desktopConnection"
      :servers-state="serversState"
      @select-server="selectDesktopServer($event.id)"
    />
    <UpdatesGate :host="desktop" />
  </div>

  <!-- Web onboarding setup view -->
  <SetupView
    v-else-if="mode === 'web-setup'"
    :theme="theme"
    :accent="accent"
    @create="createWebServer"
    @theme-change="updateTheme"
    @accent-change="updateAccent"
  />

  <!-- Active Shell (Web or Desktop) -->
  <div
    v-else-if="mode === 'shell' && activeServer !== null"
    :class="desktop !== null ? styles.desktopRoot : styles.webRoot"
  >
    <!-- Web connection lost error view -->
    <ConnectionErrorView
      v-if="showWebConnectionError"
      :server="activeServer"
      :error="lostError!"
      :reconnecting="serviceStatus.phase === 'connecting'"
      :servers-state="serversState"
      @retry="retryShell"
      @servers-change="updateServers"
    />

    <!-- Initial daemon status connecting splash -->
    <div
      v-else-if="showInitialConnecting && desktop !== null"
      :class="styles.desktopConnectingView"
    >
      <AppSpinner
        :class="styles.connectingSpinner"
        :size="22"
      />
    </div>
    <div
      v-else-if="showInitialConnecting"
      :class="styles.connectingView"
    >
      <Brand :class="styles.connectingBrand" />
      <AppSpinner
        :class="styles.connectingSpinner"
        :size="22"
      />
    </div>

    <!-- Full-screen Tailscale SSH terminal -->
    <TailscaleSSHView
      v-else-if="showTailscaleSSH && route.page === 'tools/tailscale/ssh'"
      :key="`${route.tag}/${route.peerID}/${route.username}/${route.terminalType}`"
      :tag="route.tag"
      :peer-i-d="route.peerID"
      :username="route.username"
      :terminal-type="route.terminalType"
    />

    <!-- Main App Shell -->
    <div
      v-else
      :class="[styles.app, !showMobileBottomNav && styles.appNoMobileNav]"
    >
      <!-- Web Mobile Top Bar & Server Switcher Sheet -->
      <MobileTopBar
        v-if="desktop === null"
        :server-info="serverInfo"
        :route="route"
        :servers-state="serversState"
        :active-server="webActiveServer"
        :reachable="reachable"
        :started="started"
        :uptime-text="uptimeText"
        :uptime-title="uptimeTitle"
        @select-server="selectWebServer"
        @manage-servers="openManageServers"
      />

      <!-- DesktopHost & Web Desktop Sidebar Rail -->
      <AppSidebar
        :is-desktop="desktop !== null"
        :server-info="serverInfo"
        :nav-destinations="navDestinations"
        :route="route"
        :servers-state="serversState"
        :active-web-server="webActiveServer"
        :reachable="reachable"
        :started="started"
        :uptime-text="uptimeText"
        :uptime-title="uptimeTitle"
        @select-server="selectWebServer"
        @manage-servers="openManageServers"
      />

      <!-- DesktopHost Content Column with DesktopToolbar -->
      <div
        v-if="desktop !== null"
        :class="styles.contentColumn"
      >
        <DesktopToolbar
          :title="desktopToolbarTitle"
          @lead-el="leadSlot = $event"
          @end-el="endSlot = $event"
        >
          <template #picker>
            <DesktopServerPicker
              :servers-state="serversState"
              :local-server-id="DESKTOP_LOCAL_SERVER.id"
              :active-id="desktopActiveServer.id"
              @select="selectDesktopServer"
            />
          </template>
          <template #controls>
            <DesktopServiceControls
              v-if="isDesktopLocal"
              :host="desktop"
            />
            <DesktopRemoteControls
              v-else
              @disconnect="exitRemote()"
            />
          </template>
        </DesktopToolbar>

        <ToolbarSlotsProvider
          :lead="leadSlot"
          :end="endSlot"
        >
          <RouteContent
            :key="shellKey"
            :route="route"
            :theme="theme"
            :accent="accent"
            :servers-state="serversState"
            @theme-change="updateTheme"
            @accent-change="updateAccent"
            @servers-change="updateServers"
          />
        </ToolbarSlotsProvider>
      </div>

      <!-- Web Main Content -->
      <RouteContent
        v-else
        :key="shellKey"
        :route="route"
        :theme="theme"
        :accent="accent"
        :servers-state="serversState"
        :prev-page="mobileSwipeNeighbors.prev"
        :next-page="mobileSwipeNeighbors.next"
        @theme-change="updateTheme"
        @accent-change="updateAccent"
        @servers-change="updateServers"
        @swipe-step="stepTopLevelRoute"
      />

      <!-- Web Mobile Miuix Bottom Navigation Bar -->
      <MobileNavBar
        v-if="showMobileBottomNav"
        :destinations="navDestinations"
      />

      <!-- Reconnecting status pill -->
      <div
        v-if="serviceStatus.phase !== 'active'"
        :class="[styles.reconnectPill, showMobileBottomNav && styles.reconnectPillAboveNav]"
        role="status"
      >
        <AppSpinner :size="14" />
        {{ t("Reconnecting...") }}
      </div>

      <!-- DesktopHost local-only global dialogs -->
      <ImportRemoteProfileDialog
        v-if="localHost !== null"
        :host="localHost"
      />
      <ImportProfileFileDialog
        v-if="localHost !== null"
        :host="localHost"
      />
      <TaildropSendRequestDialog
        v-if="localHost !== null"
        :host="localHost"
      />
    </div>

    <UpdatesGate
      v-if="desktop !== null"
      :host="desktop"
    />
  </div>

  <!-- Global Error Dialog, Deprecated Warnings Gate & Snackbar Host -->
  <GlobalOverlays
    :api="activeApi"
    :started="started"
  />
</template>
