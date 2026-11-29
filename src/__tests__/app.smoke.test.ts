// @vitest-environment happy-dom
import { create } from "@bufbuild/protobuf";
import type { StreamResponse, Transport, UnaryResponse } from "@connectrpc/connect";
import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

import App from "../App.vue";
import TrayMenu from "../TrayMenu.vue";
import {
  applyAccent,
  applyTheme,
  loadAccentPreference,
  loadThemePreference,
} from "../app/context";
import type { DesktopHost } from "../app/desktop";
import { dismissError, showError } from "../app/errorStore";
import {
  ClashModeStatusSchema,
  DefaultLogLevelSchema,
  GroupItemSchema,
  GroupSchema,
  GroupsSchema,
  LogLevel,
  ServiceStatusSchema,
  ServiceStatus_Type,
  StartedAtSchema,
  StatusSchema,
  VersionSchema,
} from "../gen/daemon/started_service_pb";
import { configurePreferenceStorage, type PreferenceStorage } from "../lib/storage";

vi.mock("../lib/reachability", () => ({
  checkServerReachable: vi.fn().mockResolvedValue(false),
  probeServerReachable: vi.fn().mockResolvedValue(undefined),
}));

function installMatchMedia(prefersDark = false) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-color-scheme: dark") ? prefersDark : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  // happy-dom's WAAPI Animation.cancel() throws an unhandled AbortError when
  // motion-v cancels an in-flight spring animation during component unmount.
  Object.defineProperty(Element.prototype, "animate", {
    writable: true,
    configurable: true,
    value: undefined,
  });
}

function waitForAbort(signal?: AbortSignal): Promise<void> {
  if (!signal) {
    return new Promise(() => {});
  }
  if (signal.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

function createMockTransport(): Transport {
  return {
    async unary(method) {
      let message: unknown = create(method.output);
      switch (method.localName) {
        case "getVersion":
          message = create(VersionSchema, { version: "1.12.0", apiVersion: 4 });
          break;
        case "getStartedAt":
          message = create(StartedAtSchema, { startedAt: BigInt(Date.now() - 60_000) });
          break;
        case "getClashModeStatus":
          message = create(ClashModeStatusSchema, {
            modeList: ["rule", "global", "direct"],
            currentMode: "rule",
          });
          break;
        case "getDefaultLogLevel":
          message = create(DefaultLogLevelSchema, { level: LogLevel.INFO });
          break;
        default:
          break;
      }
      return {
        stream: false,
        service: method.parent,
        method,
        header: new Headers(),
        trailer: new Headers(),
        message,
      } as UnaryResponse<typeof method.input, typeof method.output>;
    },

    async stream(method, signal) {
      async function* body() {
        switch (method.localName) {
          case "subscribeServiceStatus":
            yield create(ServiceStatusSchema, {
              status: ServiceStatus_Type.STARTED,
            });
            break;
          case "subscribeGroups":
            yield create(GroupsSchema, {
              group: [
                create(GroupSchema, {
                  tag: "Proxy",
                  type: "selector",
                  selectable: true,
                  selected: "HK-01",
                  isExpand: true,
                  items: [
                    create(GroupItemSchema, {
                      tag: "HK-01",
                      type: "vless",
                      urlTestDelay: 42,
                    }),
                    create(GroupItemSchema, {
                      tag: "US-01",
                      type: "trojan",
                      urlTestDelay: 180,
                    }),
                  ],
                }),
              ],
            });
            break;
          case "subscribeStatus":
            yield create(StatusSchema, {
              memory: BigInt(48 * 1024 * 1024),
              goroutines: 36,
              connectionsIn: 4,
              connectionsOut: 6,
              trafficAvailable: true,
              uplink: BigInt(1024),
              downlink: BigInt(8192),
              uplinkTotal: BigInt(65_536),
              downlinkTotal: BigInt(524_288),
            });
            break;
          default:
            break;
        }
        await waitForAbort(signal);
      }

      return {
        stream: true,
        service: method.parent,
        method,
        header: new Headers(),
        trailer: new Headers(),
        message: body(),
      } as StreamResponse<typeof method.input, typeof method.output>;
    },
  };
}

function createMemoryPreferences(): PreferenceStorage {
  const store = new Map<string, unknown>();
  const listeners = new Set<(name: string) => void>();
  return {
    get: (name) => store.get(name),
    set: (name, value) => {
      store.set(name, value);
      for (const listener of listeners) {
        listener(name);
      }
    },
    remove: (name) => {
      store.delete(name);
      for (const listener of listeners) {
        listener(name);
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function createMockDesktopHost(): DesktopHost {
  const noopUnsub = () => () => {};
  const emptyAsyncIterable = <T,>(): AsyncIterable<T> => ({
    async *[Symbol.asyncIterator]() {},
  });

  return {
    platform: "linux",
    appVersion: vi.fn().mockResolvedValue("1.12.0"),
    transport: createMockTransport(),
    preferences: createMemoryPreferences(),
    daemon: {
      getState: vi.fn().mockResolvedValue({
        phase: "connected",
        daemonVersion: "1.12.0",
      }),
      onStateChanged: vi.fn().mockImplementation(noopUnsub),
      retryConnection: vi.fn(),
    },
    terminal: {
      openWindow: vi.fn(),
      closeWindow: vi.fn(),
      readClipboardText: vi.fn().mockResolvedValue(""),
      writeClipboardText: vi.fn().mockResolvedValue(undefined),
      openContextMenu: vi.fn().mockResolvedValue(null),
    },
    profileEditor: {
      openWindow: vi.fn(),
      closeWindow: vi.fn(),
      setDirty: vi.fn(),
      onCloseRequested: vi.fn().mockImplementation(noopUnsub),
    },
    openConnectBrowser: {
      authenticate: vi.fn().mockResolvedValue(null),
      cancel: vi.fn(),
    },
    setup: {
      repairInstall: vi.fn().mockResolvedValue(true),
      repairStart: vi.fn().mockResolvedValue(true),
    },
    service: {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(undefined),
      takeOver: vi.fn().mockResolvedValue(undefined),
    },
    servers: {
      load: vi.fn().mockResolvedValue({ servers: [], activeId: null }),
      save: vi.fn().mockResolvedValue(undefined),
    },
    configuration: {
      check: vi.fn().mockResolvedValue(undefined),
      format: vi.fn().mockImplementation(async (content: string) => content),
      generateSchema: vi.fn().mockResolvedValue("{}"),
    },
    tools: {
      startStandaloneNetworkQualityTest: () => emptyAsyncIterable(),
      startStandaloneSTUNTest: () => emptyAsyncIterable(),
    },
    systemProxy: {
      status: vi.fn().mockResolvedValue({ available: true, enabled: false }),
      setEnabled: vi.fn().mockResolvedValue(undefined),
    },
    core: {
      info: vi.fn().mockResolvedValue({ version: "1.12.0" }),
      securitySettings: vi
        .fn()
        .mockResolvedValue({ available: true, insecureModeEnabled: false }),
      setInsecureModeEnabled: vi.fn().mockResolvedValue(undefined),
      workingDirectory: vi.fn().mockResolvedValue({ path: "/tmp/sing-box", size: 1024 }),
      destroyWorkingDirectory: vi.fn().mockResolvedValue(undefined),
    },
    reports: {
      crash: {
        list: vi.fn().mockResolvedValue([]),
        read: vi.fn().mockResolvedValue([]),
        markRead: vi.fn().mockResolvedValue(undefined),
        exportFile: vi.fn().mockResolvedValue(false),
        createArchive: vi
          .fn()
          .mockResolvedValue({ fileName: "crash.zip", data: new Uint8Array(), mediaType: "application/zip" }),
        remove: vi.fn().mockResolvedValue(undefined),
        removeAll: vi.fn().mockResolvedValue(undefined),
      },
      oom: {
        list: vi.fn().mockResolvedValue([]),
        read: vi.fn().mockResolvedValue([]),
        markRead: vi.fn().mockResolvedValue(undefined),
        exportFile: vi.fn().mockResolvedValue(false),
        createArchive: vi
          .fn()
          .mockResolvedValue({ fileName: "oom.zip", data: new Uint8Array(), mediaType: "application/zip" }),
        remove: vi.fn().mockResolvedValue(undefined),
        removeAll: vi.fn().mockResolvedValue(undefined),
      },
      power: {
        list: vi.fn().mockResolvedValue([]),
        read: vi.fn().mockResolvedValue([]),
        markRead: vi.fn().mockResolvedValue(undefined),
        exportFile: vi.fn().mockResolvedValue(false),
        createArchive: vi
          .fn()
          .mockResolvedValue({ fileName: "power.zip", data: new Uint8Array(), mediaType: "application/zip" }),
        remove: vi.fn().mockResolvedValue(undefined),
        removeAll: vi.fn().mockResolvedValue(undefined),
      },
      triggerDebugCrash: vi.fn().mockResolvedValue(undefined),
      triggerAppCrash: vi.fn().mockResolvedValue(undefined),
      triggerOOMReport: vi.fn().mockResolvedValue(undefined),
    },
    profiles: {
      list: vi.fn().mockResolvedValue({
        selectedId: "p1",
        profiles: [
          {
            id: "p1",
            name: "Default",
            type: "local",
            autoUpdate: false,
            autoUpdateIntervalMinutes: 60,
          },
        ],
      }),
      onChanged: vi.fn().mockImplementation(noopUnsub),
      create: vi.fn().mockResolvedValue(undefined),
      updateMetadata: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined),
      reorder: vi.fn().mockResolvedValue(undefined),
      select: vi.fn().mockResolvedValue(undefined),
      readContent: vi.fn().mockResolvedValue("{}"),
      writeContent: vi.fn().mockResolvedValue(undefined),
      updateRemote: vi.fn().mockResolvedValue(undefined),
      pickImportFile: vi.fn().mockResolvedValue(null),
      exportFile: vi.fn().mockResolvedValue(false),
      importData: vi.fn().mockResolvedValue(undefined),
      decodeData: vi.fn().mockResolvedValue({ name: "Imported" }),
      exportData: vi.fn().mockResolvedValue(false),
      encodeData: vi.fn().mockResolvedValue(new Uint8Array()),
    },
    settings: {
      get: vi.fn().mockResolvedValue({
        speedMode: "enabled",
        openAtLogin: false,
        trayEnabled: true,
        trayInBackground: false,
        oomKillerEnabled: false,
        oomMemoryLimitMB: 256,
        oomKillerKillConnections: false,
        powerReportEnabled: false,
      }),
      setSpeedMode: vi.fn().mockResolvedValue(undefined),
      setOpenAtLogin: vi.fn().mockResolvedValue(undefined),
      setTrayEnabled: vi.fn().mockResolvedValue(undefined),
      setTrayInBackground: vi.fn().mockResolvedValue(undefined),
      setOOMKillerEnabled: vi.fn().mockResolvedValue(undefined),
      setOOMMemoryLimitMB: vi.fn().mockResolvedValue(undefined),
      setOOMKillerKillConnections: vi.fn().mockResolvedValue(undefined),
      setPowerReportEnabled: vi.fn().mockResolvedValue(undefined),
      cacheSize: vi.fn().mockResolvedValue(0),
      clearCache: vi.fn().mockResolvedValue(undefined),
    },
    updates: {
      state: vi.fn().mockResolvedValue({
        supported: false,
        track: "stable",
        checkUpdateEnabled: false,
        prompted: true,
        info: null,
        checking: false,
        downloading: false,
        installing: false,
        downloadProgress: 0,
      }),
      check: vi.fn().mockResolvedValue(null),
      getGitHubToken: vi.fn().mockResolvedValue(""),
      setGitHubToken: vi.fn().mockResolvedValue(undefined),
      downloadAndInstall: vi.fn().mockResolvedValue("started"),
      installWithElevation: vi.fn().mockResolvedValue(false),
      setTrack: vi.fn().mockResolvedValue(undefined),
      setCheckUpdateEnabled: vi.fn().mockResolvedValue(undefined),
      setPrompted: vi.fn().mockResolvedValue(undefined),
      markShown: vi.fn().mockResolvedValue(undefined),
      onStateChanged: vi.fn().mockImplementation(noopUnsub),
      onPresentRequested: vi.fn().mockImplementation(noopUnsub),
    },
    taildrop: {
      pathForFile: () => "",
      startSend: vi.fn(),
      cancelSend: vi.fn(),
      onSendEvent: vi.fn().mockImplementation(noopUnsub),
      download: vi.fn().mockResolvedValue(false),
      onDownloadProgress: vi.fn().mockImplementation(noopUnsub),
    },
    application: {
      shareFile: vi.fn().mockResolvedValue(undefined),
      showMainWindow: vi.fn(),
      closeTrayMenu: vi.fn(),
      quit: vi.fn(),
    },
    onImportRemoteProfile: vi.fn().mockImplementation(noopUnsub),
    onImportProfileFile: vi.fn().mockImplementation(noopUnsub),
    onTaildropSendRequested: vi.fn().mockImplementation(noopUnsub),
  };
}

async function settle(ms = 30) {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, ms));
  await flushPromises();
  await nextTick();
}

describe("Vue 3 + Miuix application smoke tests", () => {
  beforeEach(() => {
    configurePreferenceStorage(createMemoryPreferences());
    localStorage.clear();
    location.hash = "";
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-accent");
    document.documentElement.classList.remove("m-theme-dark");
    document.documentElement.lang = "en";
    document.documentElement.dir = "ltr";
    document.body.innerHTML = "";
    document.body.removeAttribute("data-platform");
    installMatchMedia(false);
    dismissError();
  });

  afterEach(() => {
    dismissError();
    document.body.innerHTML = "";
  });

  it("mounts Web App into SetupView with Miuix inputs, SecretInput toggle, and ReachabilityIndicator", async () => {
    const wrapper = mount(App, { attachTo: document.body });
    await settle();

    expect(wrapper.text()).toContain("sing-box");
    expect(wrapper.text()).toContain("dashboard");

    // MiuixInput fields for Name & URL plus SecretInput password field
    const inputs = wrapper.findAll("input");
    expect(inputs.length).toBeGreaterThanOrEqual(3);

    const secretField = wrapper.find('input[type="password"]');
    expect(secretField.exists()).toBe(true);

    // Toggle secret visibility
    const toggleBtn = wrapper.find('button[aria-label="Show secret"]');
    expect(toggleBtn.exists()).toBe(true);
    await toggleBtn.trigger("click");
    expect(wrapper.find('input[type="password"]').exists()).toBe(false);

    // Fill URL and verify ReachabilityIndicator transitions Checking... -> Available (300ms debounce)
    const urlInput = inputs[1];
    await urlInput.setValue("http://127.0.0.1:9090");
    await settle(20);
    expect(wrapper.text()).toContain("Checking...");
    await settle(360);
    expect(wrapper.text()).toContain("Available");

    // Snackbar host mounted at root
    expect(document.body.querySelector(".m-snackbar-host")).not.toBeNull();

    wrapper.unmount();
  });

  it("mounts DesktopApp with DesktopToolbar, sidebar navigation, UpdatesGate, and hash route switching", async () => {
    const host = createMockDesktopHost();
    const wrapper = mount(App, {
      props: { desktop: host },
      attachTo: document.body,
    });
    await settle(60);

    expect(document.body.dataset.platform).toBe("linux");
    expect(wrapper.find("header").exists()).toBe(true);
    expect(wrapper.text()).toContain("Overview");
    expect(wrapper.text()).toContain("Groups");
    expect(wrapper.text()).toContain("Connections");
    expect(wrapper.text()).toContain("Logs");
    expect(wrapper.text()).toContain("Tools");
    expect(wrapper.text()).toContain("Settings");
    expect(host.updates.state).toHaveBeenCalled();

    // Switch route to Groups and verify mocked group renders
    location.hash = "#/groups";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await settle(60);
    expect(wrapper.text()).toContain("Proxy");
    expect(wrapper.text()).toContain("HK-01");

    // Switch route to Settings
    location.hash = "#/settings";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await settle(40);
    expect(wrapper.text()).toContain("Documentation");

    wrapper.unmount();
  });

  it("mounts TrayMenu with MiuixSwitch, status, Profiles submenu, and Groups cascade", async () => {
    const host = createMockDesktopHost();
    const wrapper = mount(TrayMenu, {
      props: { desktop: host },
      attachTo: document.body,
    });
    await settle(60);

    expect(wrapper.text()).toContain("sing-box");
    expect(wrapper.find(".m-switch").exists()).toBe(true);
    expect(wrapper.text()).toContain("Profiles");
    expect(wrapper.text()).toContain("Default");
    expect(wrapper.text()).toContain("Groups");

    // Open Profiles submenu
    const profilesBtn = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Profiles"));
    expect(profilesBtn).toBeDefined();
    await profilesBtn!.trigger("click");
    await nextTick();
    expect(wrapper.find('[data-tray-cascade-level="1"]').exists()).toBe(true);

    // Open Groups submenu and level-2 node list
    const groupsBtn = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Groups"));
    expect(groupsBtn).toBeDefined();
    await groupsBtn!.trigger("click");
    await nextTick();
    expect(wrapper.text()).toContain("URLTest All");
    expect(wrapper.text()).toContain("Proxy");

    const proxyBtn = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Proxy"));
    expect(proxyBtn).toBeDefined();
    await proxyBtn!.trigger("click");
    await nextTick();
    expect(wrapper.text()).toContain("HK-01");
    expect(wrapper.text()).toContain("US-01");

    wrapper.unmount();
  });

  it("syncs Miuix theme, accent presets + custom hex, RTL i18n (fa), and GlobalErrorDialog", async () => {
    const wrapper = mount(App, { attachTo: document.body });
    await settle();

    // Theme switching syncs BOTH dataset.theme and .m-theme-dark
    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.classList.contains("m-theme-dark")).toBe(true);

    applyTheme("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.classList.contains("m-theme-dark")).toBe(false);
    expect(loadThemePreference()).toBe("auto");

    // Accent preset + custom hex
    applyAccent("purple");
    expect(document.documentElement.dataset.accent).toBe("purple");
    applyAccent("#ff5500");
    expect(document.documentElement.dataset.accent).toBe("custom");
    expect(document.documentElement.style.getPropertyValue("--custom-accent")).toBe("#ff5500");
    expect(document.documentElement.style.getPropertyValue("--on-accent")).toMatch(/^#/);
    expect(loadAccentPreference()).toBe("default");

    // Switch language to Persian (fa) via LanguageSelect popover -> RTL
    const langTrigger = wrapper.find('button[aria-label="Language"]');
    expect(langTrigger.exists()).toBe(true);
    await langTrigger.trigger("click");
    await nextTick();
    const faOption = Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="option"]')).find(
      (btn) => btn.textContent?.includes("فارسی"),
    );
    expect(faOption).toBeDefined();
    faOption!.click();
    await nextTick();
    expect(document.documentElement.lang).toBe("fa");
    expect(document.documentElement.dir).toBe("rtl");

    // GlobalErrorDialog via errorStore
    showError("Smoke test failure");
    await settle(20);
    expect(document.body.textContent).toContain("Smoke test failure");

    dismissError();
    await settle(20);
    expect(document.body.textContent).not.toContain("Smoke test failure");

    wrapper.unmount();
  });
});
