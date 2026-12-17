import { computed, onScopeDispose, shallowRef, type ComputedRef } from "vue";
import type { ExtendedIcon } from "miuix-vue/icons";

import type { Translate } from "./i18n";
import { SSH_DEFAULT_TERMINAL_TYPE, SSH_DEFAULT_USERNAME } from "../lib/tailscaleSSH";
import {
  crashReportFileDisplayName,
  crashReportTitle,
  oomReportFileDisplayName,
  oomReportTitle,
  powerReportFileDisplayName,
  powerReportTitle,
} from "../views/reportFormat";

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

export interface NavDestination {
  page: string;
  label: string;
  icon: ExtendedIcon;
  active: boolean;
  showTaildropBadge?: boolean;
}

export function routeFromHash(locationHash: string): Route {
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

export function isStartedOnlyToolsSubpage(page: string): boolean {
  return (
    page.startsWith("tools/tailscale") ||
    page.startsWith("tools/usbip") ||
    page.startsWith("tools/openconnect") ||
    page.startsWith("tools/openvpn")
  );
}

export function isLocalReportsPage(page: string): boolean {
  return (
    page.startsWith("tools/crash-reports") ||
    page.startsWith("tools/oom-reports") ||
    page.startsWith("tools/power-reports")
  );
}

export type TopLevelPage =
  | "overview"
  | "groups"
  | "connections"
  | "logs"
  | "tools"
  | "settings";

export function isTopLevelPage(page: string): page is TopLevelPage {
  return (
    page === "overview" ||
    page === "groups" ||
    page === "connections" ||
    page === "logs" ||
    page === "tools" ||
    page === "settings"
  );
}

export function routeTitle(route: Route, t: Translate, language: string): string {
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

export function useHashRoute(): ComputedRef<Route> {
  const locationHash = shallowRef(location.hash);
  const onHashChange = () => {
    locationHash.value = location.hash;
  };
  window.addEventListener("hashchange", onHashChange);
  onScopeDispose(() => window.removeEventListener("hashchange", onHashChange));
  return computed<Route>(() => routeFromHash(locationHash.value));
}
