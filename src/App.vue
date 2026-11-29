<script lang="ts">
export type Route =
  | { page: "overview" }
  | { page: "groups" }
  | { page: "connections" }
  | { page: "logs" }
  | { page: "tools" }
  | { page: "tools/network-quality" }
  | { page: "tools/stun" }
  | { page: "tools/tailscale"; tag: string }
  | {
      page: "tools/tailscale/ssh";
      tag: string;
      peerID: string;
      username: string;
      terminalType: string;
    }
  | { page: "tools/tailscale/taildrop"; tag: string }
  | { page: "tools/usbip"; tag: string }
  | { page: "tools/crash-reports" }
  | { page: "tools/crash-reports/detail"; name: string; crashedAt: number | null }
  | { page: "tools/crash-reports/file"; name: string; file: string; crashedAt: number | null }
  | { page: "tools/oom-reports" }
  | { page: "tools/oom-reports/detail"; name: string; recordedAt: number | null }
  | { page: "tools/oom-reports/file"; name: string; file: string; recordedAt: number | null }
  | { page: "tools/power-reports" }
  | { page: "tools/power-reports/detail"; name: string; recordedAt: number | null }
  | { page: "tools/power-reports/file"; name: string; file: string; recordedAt: number | null }
  | { page: "tools/openconnect"; tag: string }
  | { page: "tools/openvpn"; tag: string }
  | { page: "settings" }
  | { page: "settings/app" }
  | { page: "settings/core" }
  | { page: "settings/preferences" }
  | { page: "settings/preferences/terminal" }
  | { page: "settings/preferences/terminal/theme"; scheme: "light" | "dark" }
  | { page: "settings/preferences/terminal/custom"; scheme: "light" | "dark" }
  | { page: "settings/servers" }
  | { page: "profile-editor"; profileId: string; readOnly: boolean };
</script>

<script setup lang="ts">
import "miuix-vue/style.css";
import "./styles/globals.css";
import "./styles/shared.css";

import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
  watchEffect,
} from "vue";
import {
  MiuixNavigationBar,
  MiuixSnackbarHost,
  showSnackbar,
  type MiuixNavigationItem,
} from "miuix-vue";

import {
  loadServersState,
  saveServersState,
  serverDisplayName,
  type Server,
  type ServersState,
} from "./api/config";
import {
  DaemonApi,
  type GroupsData,
  type ServerInfo,
  type ServiceStatusData,
} from "./api/daemon";
import { formatDateTime, formatUptime, isHttpUrl } from "./api/format";
import { isTerminalCode, type StreamSnapshot, type StreamStore } from "./api/stream";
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
import { loadDisableDeprecatedWarnings } from "./app/deprecatedWarnings";
import {
  provideDesktopHost,
  provideDesktopLocal,
  type DaemonConnectionState,
  type DesktopHost,
} from "./app/desktop";
import { dismissError, showError, useCurrentError } from "./app/errorStore";
import { RECONNECT_GRACE_MS, useDismiss } from "./app/hooks";
import { provideI18n, type Translate } from "./app/i18n";
import DesktopRemoteControls from "./components/DesktopRemoteControls.vue";
import DesktopServerPicker from "./components/DesktopServerPicker.vue";
import DesktopServiceControls from "./components/DesktopServiceControls.vue";
import DesktopToolbar from "./components/DesktopToolbar.vue";
import ToolbarSlotsProvider from "./components/ToolbarSlotsProvider.vue";
import {
  AppBottomSheet,
  AppButton,
  AppDialog,
  AppIcon,
  AppSpinner,
  Brand,
  StateDot,
  type IconName,
} from "./components/ui";
import {
  ServiceStatus_Type,
  type DeprecatedWarning,
} from "./gen/daemon/started_service_pb";
import { loadStoredString, saveStoredString } from "./lib/storage";
import { SSH_DEFAULT_TERMINAL_TYPE, SSH_DEFAULT_USERNAME } from "./lib/tailscaleSSH";
import ConnectionErrorView from "./views/ConnectionErrorView.vue";
import ConnectionsView from "./views/ConnectionsView.vue";
import {
  CrashReportDetailView,
  CrashReportFileView,
  CrashReportListView,
} from "./views/CrashReportsView";
import DesktopSetupView from "./views/DesktopSetupView.vue";
import GroupsView from "./views/GroupsView.vue";
import LogsView from "./views/LogsView.vue";
import {
  OOMReportDetailView,
  OOMReportFileView,
  OOMReportListView,
} from "./views/OOMReportsView";
import OpenConnectView from "./views/OpenConnectView.vue";
import OpenVPNView from "./views/OpenVPNView.vue";
import OverviewView from "./views/OverviewView.vue";
import {
  PowerReportDetailView,
  PowerReportFileView,
  PowerReportListView,
} from "./views/PowerReportsView";
import {
  ImportProfileFileDialog,
  ImportRemoteProfileDialog,
  ProfileContentWindow,
} from "./views/ProfileViews";
import {
  crashReportFileDisplayName,
  crashReportTitle,
  oomReportFileDisplayName,
  oomReportTitle,
  powerReportFileDisplayName,
  powerReportTitle,
} from "./views/reportFormat";
import {
  AppSettingsView,
  CoreView,
  PreferencesView,
  ServersView,
  SettingsView,
  TerminalConfigurationView,
  TerminalThemeEditorView,
  TerminalThemePickerView,
} from "./views/SettingsView";
import SetupView from "./views/SetupView.vue";
import {
  TaildropNavBadge,
  TaildropSendRequestDialog,
  TaildropView,
} from "./views/TaildropView";
import TailscaleEndpointView from "./views/TailscaleView.vue";
import { TailscaleSSHView } from "./views/TerminalView";
import { NetworkQualityView, STUNTestView, ToolsView } from "./views/ToolsView";
import { UpdatesGate } from "./views/UpdateViews";
import UsbipView from "./views/UsbipView.vue";
import styles from "./App.module.css";

const DESKTOP_LOCAL_SERVER: Server = { id: "local", name: "sing-box", url: "", secret: "" };
const DESKTOP_ACTIVE_KEY = "desktop-active-server";

const INITIAL_SERVICE_STATUS: StreamSnapshot<ServiceStatusData> = {
  phase: "connecting",
  data: { status: null },
};

const INITIAL_GROUPS: StreamSnapshot<GroupsData> = {
  phase: "connecting",
  data: { loaded: false, groups: [] },
};

function routeFromHash(locationHash: string): Route {
  const hash = locationHash.replace(/^#\/?/, "");
  const queryIndex = hash.indexOf("?");
  const query = new URLSearchParams(queryIndex >= 0 ? hash.slice(queryIndex + 1) : "");
  const segments = (queryIndex >= 0 ? hash.slice(0, queryIndex) : hash)
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
  switch (segments[0]) {
    case "profile-editor":
      if (segments[1]) {
        return {
          page: "profile-editor",
          profileId: segments[1],
          readOnly: query.get("readOnly") === "true",
        };
      }
      return { page: "overview" };
    case "groups":
      return { page: "groups" };
    case "connections":
      return { page: "connections" };
    case "logs":
      return { page: "logs" };
    case "tools":
      switch (segments[1]) {
        case "network-quality":
          return { page: "tools/network-quality" };
        case "stun":
          return { page: "tools/stun" };
        case "tailscale":
          if (segments[3] === "ssh" && segments[4]) {
            return {
              page: "tools/tailscale/ssh",
              tag: segments[2] ?? "",
              peerID: segments[4],
              username: query.get("username") || SSH_DEFAULT_USERNAME,
              terminalType: query.get("terminalType") || SSH_DEFAULT_TERMINAL_TYPE,
            };
          }
          if (segments[3] === "taildrop") {
            return { page: "tools/tailscale/taildrop", tag: segments[2] ?? "" };
          }
          return { page: "tools/tailscale", tag: segments[2] ?? "" };
        case "usbip":
          return { page: "tools/usbip", tag: segments[2] ?? "" };
        case "openconnect":
          return { page: "tools/openconnect", tag: segments[2] ?? "" };
        case "openvpn":
          return { page: "tools/openvpn", tag: segments[2] ?? "" };
        case "crash-reports": {
          if (segments[2]) {
            const atParam = query.get("at");
            const crashedAt = atParam !== null && /^\d+$/.test(atParam) ? Number(atParam) : null;
            if (segments[3]) {
              return {
                page: "tools/crash-reports/file",
                name: segments[2],
                file: segments[3],
                crashedAt,
              };
            }
            return { page: "tools/crash-reports/detail", name: segments[2], crashedAt };
          }
          return { page: "tools/crash-reports" };
        }
        case "oom-reports": {
          if (segments[2]) {
            const atParam = query.get("at");
            const recordedAt = atParam !== null && /^\d+$/.test(atParam) ? Number(atParam) : null;
            if (segments[3]) {
              return {
                page: "tools/oom-reports/file",
                name: segments[2],
                file: segments[3],
                recordedAt,
              };
            }
            return { page: "tools/oom-reports/detail", name: segments[2], recordedAt };
          }
          return { page: "tools/oom-reports" };
        }
        case "power-reports": {
          if (segments[2]) {
            const atParam = query.get("at");
            const recordedAt = atParam !== null && /^\d+$/.test(atParam) ? Number(atParam) : null;
            if (segments[3]) {
              return {
                page: "tools/power-reports/file",
                name: segments[2],
                file: segments[3],
                recordedAt,
              };
            }
            return { page: "tools/power-reports/detail", name: segments[2], recordedAt };
          }
          return { page: "tools/power-reports" };
        }
        default:
          return { page: "tools" };
      }
    case "settings":
      switch (segments[1]) {
        case "app":
          return { page: "settings/app" };
        case "core":
          return { page: "settings/core" };
        case "preferences":
          if (segments[2] === "terminal") {
            if (segments[3] === "theme" && (segments[4] === "light" || segments[4] === "dark")) {
              return { page: "settings/preferences/terminal/theme", scheme: segments[4] };
            }
            if (segments[3] === "custom" && (segments[4] === "light" || segments[4] === "dark")) {
              return { page: "settings/preferences/terminal/custom", scheme: segments[4] };
            }
            return { page: "settings/preferences/terminal" };
          }
          return { page: "settings/preferences" };
        case "servers":
          return { page: "settings/servers" };
        default:
          return { page: "settings" };
      }
    default:
      return { page: "overview" };
  }
}

function isStartedOnlyToolsSubpage(page: string): boolean {
  return (
    page.startsWith("tools/tailscale") ||
    page.startsWith("tools/usbip") ||
    page.startsWith("tools/openconnect") ||
    page.startsWith("tools/openvpn")
  );
}

function isLocalReportsPage(page: string): boolean {
  return (
    page.startsWith("tools/crash-reports") ||
    page.startsWith("tools/oom-reports") ||
    page.startsWith("tools/power-reports")
  );
}

function routeTitle(route: Route, t: Translate, language: string): string {
  switch (route.page) {
    case "overview":
      return t("Dashboard");
    case "groups":
      return t("Groups");
    case "connections":
      return t("Connections");
    case "logs":
      return t("Logs");
    case "tools":
      return t("Tools");
    case "tools/network-quality":
      return t("Network Quality");
    case "tools/stun":
      return t("STUN Test");
    case "tools/tailscale":
      return route.tag !== "" ? t("Tailscale: {tag}", { tag: route.tag }) : "Tailscale";
    case "tools/tailscale/ssh":
      return t("Tools");
    case "tools/tailscale/taildrop":
      return "Taildrop";
    case "tools/usbip":
      return route.tag !== "" ? t("USB/IP: {tag}", { tag: route.tag }) : "USB/IP";
    case "tools/openconnect":
      return route.tag !== "" ? `OpenConnect: ${route.tag}` : "OpenConnect";
    case "tools/openvpn":
      return route.tag !== "" ? `OpenVPN: ${route.tag}` : "OpenVPN";
    case "tools/crash-reports":
      return t("Crash Report");
    case "tools/crash-reports/detail":
      return crashReportTitle(route.name, route.crashedAt, language);
    case "tools/crash-reports/file":
      return crashReportFileDisplayName(route.file, t);
    case "tools/oom-reports":
      return t("OOM Report");
    case "tools/oom-reports/detail":
      return oomReportTitle(route.name, route.recordedAt, language);
    case "tools/oom-reports/file":
      return oomReportFileDisplayName(route.file, t);
    case "tools/power-reports":
      return t("Power Report");
    case "tools/power-reports/detail":
      return powerReportTitle(route.name, route.recordedAt, language);
    case "tools/power-reports/file":
      return powerReportFileDisplayName(route.file, t);
    case "settings":
      return t("Settings");
    case "settings/app":
      return t("App");
    case "settings/core":
      return t("Core");
    case "settings/preferences":
      return t("Preferences");
    case "settings/preferences/terminal":
      return t("Terminal Configuration");
    case "settings/preferences/terminal/theme":
      return route.scheme === "dark" ? t("Dark") : t("Light");
    case "settings/preferences/terminal/custom":
      return t("Custom theme");
    case "settings/servers":
      return t("Remote Control");
    case "profile-editor":
      return route.readOnly ? t("View Content") : t("Edit Content");
  }
}

interface NavDestination {
  page: string;
  label: string;
  icon: IconName;
  active: boolean;
  showTaildropBadge?: boolean;
}

const props = defineProps<{
  desktop?: DesktopHost;
}>();

const desktop = computed<DesktopHost | null>(() => props.desktop ?? null);

// Root context providers
const { t, language } = provideI18n();
provideDesktopHost(desktop);

const isMobile = useIsMobile();
const now = useNow();

// Global app preferences & hash routing
const serversState = ref<ServersState>(
  desktop.value === null ? loadServersState() : { servers: [], activeId: null },
);
const serversReady = ref(desktop.value === null);
const theme = ref<ThemePreference>(loadThemePreference());
const accent = ref<AccentPreference>(loadAccentPreference());
const locationHash = ref(location.hash);
const route = computed<Route>(() => routeFromHash(locationHash.value));

function onHashChange() {
  locationHash.value = location.hash;
}

let unwatchSystemTheme: (() => void) | null = null;

onMounted(() => {
  window.addEventListener("hashchange", onHashChange);
  unwatchSystemTheme = watchSystemTheme(() => loadThemePreference());
});

onBeforeUnmount(() => {
  window.removeEventListener("hashchange", onHashChange);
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
const connectionResolvedOnce = ref(false);
const desktopActiveId = ref<string>(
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
const generation = ref(0);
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

// Core streams (subscribed only when shell has an active DaemonApi)
const serviceStatus = shallowRef<StreamSnapshot<ServiceStatusData>>(INITIAL_SERVICE_STATUS);
const groups = shallowRef<StreamSnapshot<GroupsData>>(INITIAL_GROUPS);

watchEffect((onCleanup) => {
  const api = activeApi.value;
  if (api === null) {
    serviceStatus.value = INITIAL_SERVICE_STATUS;
    groups.value = INITIAL_GROUPS;
    return;
  }
  serviceStatus.value = api.serviceStatus.getSnapshot();
  groups.value = api.groups.getSnapshot();
  const unsubStatus = api.serviceStatus.subscribe(() => {
    serviceStatus.value = api.serviceStatus.getSnapshot();
  });
  const unsubGroups = api.groups.subscribe(() => {
    groups.value = api.groups.getSnapshot();
  });
  onCleanup(() => {
    unsubStatus();
    unsubGroups();
  });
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
const outageError = ref<string | null>(null);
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
const endpointCount = ref(0);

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
const leadSlot = ref<HTMLElement | null>(null);
const endSlot = ref<HTMLElement | null>(null);

// Navigation destinations (shared between Desktop sidebar, Web rail, and Mobile MiuixNavigationBar)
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
        icon: "dashboard",
        active: page === "overview",
      });
      if (hasGroups.value) {
        items.push({
          page: "groups",
          label: t("Groups"),
          icon: "folder",
          active: page === "groups",
        });
      }
      items.push({
        page: "connections",
        label: t("Connections"),
        icon: "swap_vert",
        active: page === "connections",
      });
    } else {
      items.push({
        page: "overview",
        label: t("Dashboard"),
        icon: "dashboard",
        active: page === "overview",
      });
    }
  } else {
    items.push({
      page: "overview",
      label: t("Overview"),
      icon: "dashboard",
      active: page === "overview",
    });
    if (hasGroups.value) {
      items.push({
        page: "groups",
        label: t("Groups"),
        icon: "folder",
        active: page === "groups",
      });
    }
    if (started.value) {
      items.push({
        page: "connections",
        label: t("Connections"),
        icon: "swap_vert",
        active: page === "connections",
      });
    }
  }

  items.push(
    {
      page: "logs",
      label: t("Logs"),
      icon: "text_snippet",
      active: page === "logs",
    },
    {
      page: "tools",
      label: t("Tools"),
      icon: "terminal",
      active: page.startsWith("tools"),
      showTaildropBadge: showTaildropBadge.value,
    },
    {
      page: "settings",
      label: t("Settings"),
      icon: "settings",
      active: page.startsWith("settings"),
    },
  );
  return items;
});

const isTopLevelRoute = computed(() => {
  const page = route.value.page;
  return (
    page === "overview" ||
    page === "groups" ||
    page === "connections" ||
    page === "logs" ||
    page === "tools" ||
    page === "settings"
  );
});

const showMobileBottomNav = computed(
  () => desktop.value === null && isMobile.value && isTopLevelRoute.value,
);

const activeNavIndex = computed(() => {
  const index = navDestinations.value.findIndex((item) => item.active);
  return index >= 0 ? index : 0;
});

const navBarItems = computed<MiuixNavigationItem[]>(() =>
  navDestinations.value.map((item) => ({ label: item.label })),
);

function selectNavIndex(index: number) {
  const destination = navDestinations.value[index];
  if (destination) {
    navigate(destination.page);
  }
}

// Web Server Picker (Desktop popover + Mobile AppBottomSheet) & Uptime
const serverPickerOpen = ref(false);
const serverPickerRef = ref<HTMLDivElement | null>(null);
const mobileServerSheetOpen = ref(false);
const startedAt = shallowRef<number | null>(null);

useDismiss(serverPickerRef, serverPickerOpen, () => {
  serverPickerOpen.value = false;
});

watch(route, () => {
  serverPickerOpen.value = false;
  mobileServerSheetOpen.value = false;
});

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
  serverPickerOpen.value = false;
  mobileServerSheetOpen.value = false;
  if (id !== serversState.value.activeId) {
    updateServers({ ...serversState.value, activeId: id });
  }
}

function openManageServers() {
  serverPickerOpen.value = false;
  mobileServerSheetOpen.value = false;
  navigate("settings/servers");
}

function retryShell() {
  generation.value += 1;
}

// Deprecated Warnings Gate (always-mounted AppDialog with 300ms stagger)
const deprecatedWarnings = shallowRef<DeprecatedWarning[]>([]);
const warningIndex = ref(0);
const warningDialogOpen = ref(false);
const displayedWarning = shallowRef<DeprecatedWarning | null>(null);
let warningTimer: number | null = null;

function clearWarningTimer() {
  if (warningTimer !== null) {
    clearTimeout(warningTimer);
    warningTimer = null;
  }
}

onBeforeUnmount(clearWarningTimer);

watch(
  [activeApi, started],
  ([api, isStarted], _prev, onCleanup) => {
    clearWarningTimer();
    deprecatedWarnings.value = [];
    warningIndex.value = 0;
    warningDialogOpen.value = false;
    if (api === null || !isStarted || loadDisableDeprecatedWarnings()) {
      return;
    }
    let stale = false;
    api
      .getDeprecatedWarnings()
      .then((list) => {
        if (!stale && !loadDisableDeprecatedWarnings() && list.length > 0) {
          deprecatedWarnings.value = list;
          warningIndex.value = 0;
          displayedWarning.value = list[0];
          warningDialogOpen.value = true;
        }
      })
      .catch(() => {});
    onCleanup(() => {
      stale = true;
    });
  },
  { immediate: true },
);

function dismissCurrentWarning() {
  if (!warningDialogOpen.value) {
    return;
  }
  warningDialogOpen.value = false;
  clearWarningTimer();
  warningTimer = window.setTimeout(() => {
    warningTimer = null;
    const nextIndex = warningIndex.value + 1;
    warningIndex.value = nextIndex;
    const next = deprecatedWarnings.value[nextIndex] ?? null;
    if (next !== null) {
      displayedWarning.value = next;
      warningDialogOpen.value = true;
    }
  }, 300);
}

function onWarningDialogUpdate(open: boolean) {
  if (!open) {
    dismissCurrentWarning();
  }
}

// Global Error Dialog (always-mounted AppDialog)
const currentError = useCurrentError();
const displayedError = ref("");

watch(
  currentError,
  (next) => {
    if (next !== null) {
      displayedError.value = next;
    }
  },
  { immediate: true },
);

const errorDialogOpen = computed({
  get: () => currentError.value !== null,
  set: (open: boolean) => {
    if (!open && currentError.value !== null) {
      dismissError();
    }
  },
});

function copyCurrentError() {
  const message = displayedError.value;
  if (message === "") {
    return;
  }
  void Promise.resolve()
    .then(() => navigator.clipboard.writeText(message))
    .then(() => {
      void showSnackbar({ message: t("Copy"), duration: "short" });
    })
    .catch(() => {});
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
      <!-- Web Mobile Top Bar (Brand + Miuix Server Switcher Pill) -->
      <header
        v-if="desktop === null"
        :class="styles.mobileTopbar"
      >
        <div :class="styles.mobileTopbarBrand">
          <span>sing-box</span>
          <span
            v-if="serverInfo"
            :class="styles.mobileTopbarVersion"
          >
            {{ serverInfo.version }}
          </span>
        </div>
        <button
          v-if="webActiveServer !== null"
          type="button"
          :class="styles.mobileServerPill"
          :aria-expanded="mobileServerSheetOpen"
          :aria-label="t('Servers')"
          @click="mobileServerSheetOpen = true"
        >
          <StateDot :tone="reachable ? 'good' : undefined" />
          <span :class="styles.mobileServerPillName">
            {{ serverDisplayName(webActiveServer) }}
          </span>
          <AppIcon
            name="unfold_more"
            :size="14"
          />
        </button>
      </header>

      <!-- DesktopHost & Web Desktop Sidebar Rail -->
      <nav :class="[styles.sidebar, desktop === null && styles.webSidebar]">
        <div
          v-if="desktop !== null"
          :class="styles.sidebarTitlebar"
        />
        <div :class="styles.sidebarBrand">
          sing-box
          <span
            v-if="serverInfo"
            :class="styles.sidebarBrandVersion"
          >
            {{ serverInfo.version }}
          </span>
        </div>

        <button
          v-for="item in navDestinations"
          :key="item.page"
          type="button"
          :class="[styles.navItem, item.active && styles.active]"
          @click="navigate(item.page)"
        >
          <AppIcon
            :name="item.icon"
            :size="18"
          />
          <span :class="styles.navItemLabel">{{ item.label }}</span>
          <TaildropNavBadge v-if="item.showTaildropBadge" />
        </button>

        <!-- Web Desktop Bottom Server Picker -->
        <div
          v-if="desktop === null && webActiveServer !== null"
          ref="serverPickerRef"
          :class="styles.serverPicker"
        >
          <button
            type="button"
            :class="styles.serverPickerButton"
            :aria-expanded="serverPickerOpen"
            @click="serverPickerOpen = !serverPickerOpen"
          >
            <span :class="styles.serverPickerText">
              <span :class="styles.serverPickerLine">
                <StateDot
                  :tone="reachable ? 'good' : undefined"
                  :class="styles.serverDot"
                />
                <span :class="styles.serverName">{{ serverDisplayName(webActiveServer) }}</span>
              </span>
              <span
                v-if="started && uptimeText !== null"
                :class="styles.serverUptime"
                :title="uptimeTitle"
              >
                <AppIcon
                  name="power_settings_new"
                  :size="10"
                />
                {{ uptimeText }}
              </span>
            </span>
            <AppIcon
              name="unfold_more"
              :size="14"
            />
          </button>

          <div
            v-if="serverPickerOpen"
            class="menu open-up"
          >
            <button
              v-for="server in serversState.servers"
              :key="server.id"
              type="button"
              class="menu-item"
              :class="{ selected: server.id === serversState.activeId }"
              @click="selectWebServer(server.id)"
            >
              <span class="menu-check">
                <AppIcon
                  v-if="server.id === serversState.activeId"
                  name="check"
                  :size="13"
                />
              </span>
              {{ serverDisplayName(server) }}
            </button>
            <div class="menu-divider" />
            <button
              type="button"
              class="menu-item"
              @click="openManageServers"
            >
              <span class="menu-check">
                <AppIcon
                  name="settings"
                  :size="13"
                />
              </span>
              {{ t("Manage servers...") }}
            </button>
          </div>
        </div>
      </nav>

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
          <main
            :key="shellKey"
            :class="styles.content"
          >
            <OverviewView v-if="route.page === 'overview'" />
            <GroupsView v-else-if="route.page === 'groups'" />
            <ConnectionsView v-else-if="route.page === 'connections'" />
            <LogsView v-else-if="route.page === 'logs'" />
            <ToolsView v-else-if="route.page === 'tools'" />
            <NetworkQualityView v-else-if="route.page === 'tools/network-quality'" />
            <STUNTestView v-else-if="route.page === 'tools/stun'" />
            <TailscaleEndpointView
              v-else-if="route.page === 'tools/tailscale'"
              :tag="route.tag"
            />
            <TaildropView
              v-else-if="route.page === 'tools/tailscale/taildrop'"
              :tag="route.tag"
            />
            <UsbipView
              v-else-if="route.page === 'tools/usbip'"
              :tag="route.tag"
            />
            <OpenConnectView
              v-else-if="route.page === 'tools/openconnect'"
              :tag="route.tag"
            />
            <OpenVPNView
              v-else-if="route.page === 'tools/openvpn'"
              :tag="route.tag"
            />
            <CrashReportListView v-else-if="route.page === 'tools/crash-reports'" />
            <CrashReportDetailView
              v-else-if="route.page === 'tools/crash-reports/detail'"
              :name="route.name"
              :crashed-at="route.crashedAt"
            />
            <CrashReportFileView
              v-else-if="route.page === 'tools/crash-reports/file'"
              :name="route.name"
              :file="route.file"
              :crashed-at="route.crashedAt"
            />
            <OOMReportListView v-else-if="route.page === 'tools/oom-reports'" />
            <OOMReportDetailView
              v-else-if="route.page === 'tools/oom-reports/detail'"
              :name="route.name"
              :recorded-at="route.recordedAt"
            />
            <OOMReportFileView
              v-else-if="route.page === 'tools/oom-reports/file'"
              :name="route.name"
              :file="route.file"
              :recorded-at="route.recordedAt"
            />
            <PowerReportListView v-else-if="route.page === 'tools/power-reports'" />
            <PowerReportDetailView
              v-else-if="route.page === 'tools/power-reports/detail'"
              :name="route.name"
              :recorded-at="route.recordedAt"
            />
            <PowerReportFileView
              v-else-if="route.page === 'tools/power-reports/file'"
              :name="route.name"
              :file="route.file"
              :recorded-at="route.recordedAt"
            />
            <SettingsView v-else-if="route.page === 'settings'" />
            <AppSettingsView
              v-else-if="route.page === 'settings/app'"
              :theme="theme"
              :accent="accent"
              @theme-change="updateTheme"
              @accent-change="updateAccent"
            />
            <CoreView v-else-if="route.page === 'settings/core'" />
            <PreferencesView
              v-else-if="route.page === 'settings/preferences'"
              :theme="theme"
              :accent="accent"
              @theme-change="updateTheme"
              @accent-change="updateAccent"
            />
            <TerminalConfigurationView
              v-else-if="route.page === 'settings/preferences/terminal'"
            />
            <TerminalThemePickerView
              v-else-if="route.page === 'settings/preferences/terminal/theme'"
              :scheme="route.scheme"
            />
            <TerminalThemeEditorView
              v-else-if="route.page === 'settings/preferences/terminal/custom'"
              :scheme="route.scheme"
            />
            <ServersView
              v-else-if="route.page === 'settings/servers'"
              :servers-state="serversState"
              @servers-change="updateServers"
            />
          </main>
        </ToolbarSlotsProvider>
      </div>

      <!-- Web Main Content -->
      <main
        v-else
        :key="shellKey"
        :class="styles.content"
      >
        <OverviewView v-if="route.page === 'overview'" />
        <GroupsView v-else-if="route.page === 'groups'" />
        <ConnectionsView v-else-if="route.page === 'connections'" />
        <LogsView v-else-if="route.page === 'logs'" />
        <ToolsView v-else-if="route.page === 'tools'" />
        <NetworkQualityView v-else-if="route.page === 'tools/network-quality'" />
        <STUNTestView v-else-if="route.page === 'tools/stun'" />
        <TailscaleEndpointView
          v-else-if="route.page === 'tools/tailscale'"
          :tag="route.tag"
        />
        <TaildropView
          v-else-if="route.page === 'tools/tailscale/taildrop'"
          :tag="route.tag"
        />
        <UsbipView
          v-else-if="route.page === 'tools/usbip'"
          :tag="route.tag"
        />
        <OpenConnectView
          v-else-if="route.page === 'tools/openconnect'"
          :tag="route.tag"
        />
        <OpenVPNView
          v-else-if="route.page === 'tools/openvpn'"
          :tag="route.tag"
        />
        <CrashReportListView v-else-if="route.page === 'tools/crash-reports'" />
        <CrashReportDetailView
          v-else-if="route.page === 'tools/crash-reports/detail'"
          :name="route.name"
          :crashed-at="route.crashedAt"
        />
        <CrashReportFileView
          v-else-if="route.page === 'tools/crash-reports/file'"
          :name="route.name"
          :file="route.file"
          :crashed-at="route.crashedAt"
        />
        <OOMReportListView v-else-if="route.page === 'tools/oom-reports'" />
        <OOMReportDetailView
          v-else-if="route.page === 'tools/oom-reports/detail'"
          :name="route.name"
          :recorded-at="route.recordedAt"
        />
        <OOMReportFileView
          v-else-if="route.page === 'tools/oom-reports/file'"
          :name="route.name"
          :file="route.file"
          :recorded-at="route.recordedAt"
        />
        <PowerReportListView v-else-if="route.page === 'tools/power-reports'" />
        <PowerReportDetailView
          v-else-if="route.page === 'tools/power-reports/detail'"
          :name="route.name"
          :recorded-at="route.recordedAt"
        />
        <PowerReportFileView
          v-else-if="route.page === 'tools/power-reports/file'"
          :name="route.name"
          :file="route.file"
          :recorded-at="route.recordedAt"
        />
        <SettingsView v-else-if="route.page === 'settings'" />
        <AppSettingsView
          v-else-if="route.page === 'settings/app'"
          :theme="theme"
          :accent="accent"
          @theme-change="updateTheme"
          @accent-change="updateAccent"
        />
        <CoreView v-else-if="route.page === 'settings/core'" />
        <PreferencesView
          v-else-if="route.page === 'settings/preferences'"
          :theme="theme"
          :accent="accent"
          @theme-change="updateTheme"
          @accent-change="updateAccent"
        />
        <TerminalConfigurationView
          v-else-if="route.page === 'settings/preferences/terminal'"
        />
        <TerminalThemePickerView
          v-else-if="route.page === 'settings/preferences/terminal/theme'"
          :scheme="route.scheme"
        />
        <TerminalThemeEditorView
          v-else-if="route.page === 'settings/preferences/terminal/custom'"
          :scheme="route.scheme"
        />
        <ServersView
          v-else-if="route.page === 'settings/servers'"
          :servers-state="serversState"
          @servers-change="updateServers"
        />
      </main>

      <!-- Web Mobile Miuix Bottom Navigation Bar -->
      <div
        v-if="showMobileBottomNav"
        :class="styles.mobileBottomNav"
      >
        <MiuixNavigationBar
          :model-value="activeNavIndex"
          :items="navBarItems"
          :show-divider="false"
          @update:model-value="selectNavIndex"
        >
          <template #icon="{ index }">
            <span :class="styles.mobileNavIcon">
              <AppIcon
                v-if="navDestinations[index]"
                :name="navDestinations[index].icon"
                :size="22"
              />
              <span
                v-if="navDestinations[index]?.showTaildropBadge"
                :class="styles.mobileNavBadge"
              >
                <TaildropNavBadge />
              </span>
            </span>
          </template>
        </MiuixNavigationBar>
      </div>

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

  <!-- Always-mounted Mobile Server Switcher BottomSheet (Web) -->
  <AppBottomSheet
    v-if="desktop === null"
    v-model="mobileServerSheetOpen"
    :title="t('Servers')"
  >
    <div :class="styles.serverSheetBody">
      <div
        v-if="started && uptimeText !== null"
        :class="styles.serverSheetUptime"
        :title="uptimeTitle"
      >
        <AppIcon
          name="power_settings_new"
          :size="14"
        />
        <span>{{ t("Uptime") }}</span>
        <span :class="styles.serverSheetUptimeValue">{{ uptimeText }}</span>
      </div>

      <div class="nav-list">
        <button
          v-for="server in serversState.servers"
          :key="server.id"
          type="button"
          class="nav-row"
          :class="server.id === serversState.activeId && styles.serverSheetRowActive"
          @click="selectWebServer(server.id)"
        >
          <StateDot
            v-if="server.id === serversState.activeId"
            :tone="reachable ? 'good' : undefined"
          />
          <AppIcon
            v-else
            name="dns"
            :size="16"
          />
          <span :class="styles.serverSheetInfo">
            <span class="server-row-name">{{ serverDisplayName(server) }}</span>
            <span class="server-row-url">{{ server.url }}</span>
          </span>
          <AppIcon
            v-if="server.id === serversState.activeId"
            name="check"
            :size="16"
            :class="styles.serverSheetCheck"
          />
        </button>
      </div>

      <AppButton
        :class="styles.serverSheetManage"
        @click="openManageServers"
      >
        <AppIcon
          name="settings"
          :size="16"
        />
        {{ t("Manage servers...") }}
      </AppButton>
    </div>
  </AppBottomSheet>

  <!-- Always-mounted Deprecated Warning Dialog -->
  <AppDialog
    :model-value="warningDialogOpen"
    :title="t('Deprecated Warning')"
    @update:model-value="onWarningDialogUpdate"
  >
    <p class="dialog-message">
      {{ displayedWarning?.message }}
    </p>
    <div class="dialog-actions-equal">
      <AppButton @click="dismissCurrentWarning">
        {{ t("Ok") }}
      </AppButton>
      <AppButton
        v-if="displayedWarning !== null && isHttpUrl(displayedWarning.migrationLink)"
        variant="primary"
        :href="displayedWarning.migrationLink"
        target="_blank"
        rel="noreferrer"
        @click="dismissCurrentWarning"
      >
        {{ t("Documentation") }}
      </AppButton>
    </div>
  </AppDialog>

  <!-- Always-mounted Global Error Dialog -->
  <AppDialog
    v-model="errorDialogOpen"
    :title="t('Error')"
  >
    <p class="dialog-message">
      {{ displayedError }}
    </p>
    <div class="dialog-actions-equal">
      <AppButton @click="copyCurrentError">
        {{ t("Copy") }}
      </AppButton>
      <AppButton
        variant="primary"
        @click="dismissError"
      >
        {{ t("Ok") }}
      </AppButton>
    </div>
  </AppDialog>

  <!-- Root Miuix Snackbar Host -->
  <MiuixSnackbarHost />
</template>
