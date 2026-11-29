import { setThemeMode } from "miuix-vue";
import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  toValue,
  watchEffect,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
} from "vue";

import type { DaemonApi } from "../api/daemon";
import { loadStoredString, removeStoredValue, saveStoredString } from "../lib/storage";

export const ApiKey: InjectionKey<ComputedRef<DaemonApi>> = Symbol("api");

export function provideApi(api: MaybeRefOrGetter<DaemonApi>): ComputedRef<DaemonApi> {
  const value = computed(() => toValue(api));
  provide(ApiKey, value);
  return value;
}

export function useApi(): ComputedRef<DaemonApi> {
  const api = inject(ApiKey, null);
  if (!api) {
    throw new Error("missing api context");
  }
  return api;
}

export function useNow(intervalMs = 1000): Readonly<Ref<number>> {
  const now = ref(Date.now());
  const timer = setInterval(() => {
    now.value = Date.now();
  }, intervalMs);
  onScopeDispose(() => clearInterval(timer));
  return now;
}

export type NavigationGuard = (proceed: () => void) => void;

let navigationGuard: NavigationGuard | null = null;

export function navigate(path: string): void {
  const go = () => {
    location.hash = `#/${path}`;
  };
  if (navigationGuard) {
    navigationGuard(go);
  } else {
    go();
  }
}

export function useNavigationGuard(
  active: MaybeRefOrGetter<boolean>,
  onBlock: NavigationGuard,
): void {
  watchEffect((onCleanup) => {
    if (!toValue(active)) {
      return;
    }
    const guard: NavigationGuard = (proceed) => onBlock(proceed);
    navigationGuard = guard;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    onCleanup(() => {
      if (navigationGuard === guard) {
        navigationGuard = null;
      }
      window.removeEventListener("beforeunload", onBeforeUnload);
    });
  });
}

export function useReconnectOnResume(api: MaybeRefOrGetter<DaemonApi>): void {
  watchEffect((onCleanup) => {
    const current = toValue(api);
    const kick = () => {
      if (!document.hidden) {
        current.reconnectNow();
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
}

const MOBILE_QUERY = "(max-width: 720px)";

export function useIsMobile(): Readonly<Ref<boolean>> {
  const media = window.matchMedia(MOBILE_QUERY);
  const isMobile = ref(media.matches);
  const onChange = () => {
    isMobile.value = media.matches;
  };
  media.addEventListener("change", onChange);
  onScopeDispose(() => media.removeEventListener("change", onChange));
  return isMobile;
}

export type ThemePreference = "auto" | "light" | "dark";

const THEME_KEY = "theme";

export function loadThemePreference(): ThemePreference {
  const value = loadStoredString(THEME_KEY);
  if (value === "light" || value === "dark") {
    return value;
  }
  return "auto";
}

export function saveThemePreference(preference: ThemePreference): void {
  saveStoredString(THEME_KEY, preference);
}

export function applyTheme(preference: ThemePreference): void {
  const dark =
    preference === "dark" ||
    (preference === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  setThemeMode(preference === "auto" ? "system" : preference);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.classList.toggle("m-theme-dark", dark);

  const surface = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim();
  if (surface) {
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute("content", surface);
    });
  }

  // iOS 26 Safari ignores theme-color and tints the status bar from the
  // .statusbar-tint probe (see globals.css). It only samples a fixed element
  // when a new node enters the render tree: color changes on a registered
  // element go unnoticed, and removals are dropped too (WebKit bug 300965).
  const tint = document.getElementById("statusbar-tint");
  if (tint) {
    const fresh = tint.cloneNode(true) as HTMLElement;
    tint.replaceWith(fresh);
    const flash = fresh.cloneNode(true) as HTMLElement;
    flash.removeAttribute("id");
    document.body.appendChild(flash);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        flash.remove();
      });
    });
  }
}

export const ACCENT_PRESETS = [
  "default",
  "blue",
  "purple",
  "pink",
  "red",
  "orange",
  "yellow",
  "green",
  "graphite",
] as const;

export type AccentPreset = (typeof ACCENT_PRESETS)[number];

export type AccentPreference = AccentPreset | (string & {});

export function isAccentPreset(value: string): value is AccentPreset {
  return (ACCENT_PRESETS as readonly string[]).includes(value);
}

export function normalizeAccentColor(value: string): string | null {
  const hex = value.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) {
    return `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
  }
  if (/^[0-9a-f]{6}$/.test(hex)) {
    return `#${hex}`;
  }
  return null;
}

const ACCENT_KEY = "accent";

export function loadAccentPreference(): AccentPreference {
  const value = loadStoredString(ACCENT_KEY);
  if (!value) {
    return "default";
  }
  if (isAccentPreset(value)) {
    return value;
  }
  return normalizeAccentColor(value) ?? "default";
}

export function saveAccentPreference(preference: AccentPreference): void {
  if (preference === "default") {
    removeStoredValue(ACCENT_KEY);
  } else {
    saveStoredString(ACCENT_KEY, preference);
  }
}

export function applyAccent(preference: AccentPreference): void {
  const root = document.documentElement;
  if (isAccentPreset(preference)) {
    root.dataset.accent = preference;
    root.style.removeProperty("--custom-accent");
    root.style.removeProperty("--on-accent");
  } else {
    root.dataset.accent = "custom";
    root.style.setProperty("--custom-accent", preference);
    const channel = (index: number) => {
      const value = parseInt(preference.slice(1 + index * 2, 3 + index * 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
    root.style.setProperty("--on-accent", luminance > 0.45 ? "#1a1a1a" : "#ffffff");
  }
}

export function watchSystemTheme(getPreference: () => ThemePreference): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => applyTheme(getPreference());
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
