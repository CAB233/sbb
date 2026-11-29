<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, watch, type CSSProperties } from "vue";

import { FitAddon } from "@xterm/addon-fit";
import { Terminal, type ITheme } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";

import { useApi, useIsMobile } from "../../app/context";
import { useDesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useKeyboardInset, useTerminalConfig } from "../../app/hooks";
import { useI18n } from "../../app/i18n";
import TerminalSessionLayout from "../../components/TerminalSessionLayout.vue";
import { SYMBOL_BAR_HEIGHT } from "../../components/TerminalSymbolBar.vue";
import { StartedService } from "../../gen/daemon/started_service_pb";
import type { SSHSessionOptions } from "../../lib/tailscaleSSH";
import {
  armModifier,
  consumeArmed,
  encodeSpecial,
  encodeText,
  hasActiveModifier,
  type ModKey,
  type Modifiers,
  type TerminalKey,
} from "../../lib/terminalKeys";
import {
  currentScheme,
  resolveTheme,
  resolveThemeSync,
  terminalFontFamily,
  terminalFontSize,
  type Scheme,
} from "../../lib/terminalTheme";

const { session, active } = defineProps<{
  session: SSHSessionOptions;
  active: boolean;
}>();

const emit = defineEmits<{
  statusLine: [line: string | null];
  titleChange: [title: string];
  exit: [clean: boolean];
}>();

const api = useApi();
const desktop = useDesktopHost();
const { t } = useI18n();
const isMobile = useIsMobile();
const keyboardInset = useKeyboardInset();
const config = useTerminalConfig();

const hostEl = shallowRef<HTMLDivElement | null>(null);
const terminalRef = shallowRef<Terminal | null>(null);
const fitRef = shallowRef<FitAddon | null>(null);
let sendRawFn: ((text: string) => void) | null = null;

const scheme = shallowRef<Scheme>(currentScheme());
const activeTheme = shallowRef<ITheme>(resolveThemeSync(config.value, scheme.value));
const connecting = shallowRef(true);
const banner = shallowRef<string | null>(null);
const modifiers = shallowRef<Modifiers>({ ctrl: "off", alt: "off" });
const armedAt: Record<ModKey, number> = { ctrl: 0, alt: 0 };

let themeObserver: MutationObserver | null = null;

onMounted(() => {
  themeObserver = new MutationObserver(() => {
    scheme.value = currentScheme();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  scheme.value = currentScheme();
});

onBeforeUnmount(() => {
  themeObserver?.disconnect();
  themeObserver = null;
});

watch(
  () => [hostEl.value, api.value, desktop.value, session] as const,
  ([host, currentApi, currentDesktop, currentSession], _prev, onCleanup) => {
    if (!host) {
      return;
    }

    connecting.value = true;
    banner.value = null;

    const initialConfig = config.value;
    const initialTheme = resolveThemeSync(initialConfig, currentScheme());
    activeTheme.value = initialTheme;

    const terminal = new Terminal({
      fontFamily: terminalFontFamily(initialConfig),
      fontSize: terminalFontSize(initialConfig),
      cursorBlink: true,
      theme: initialTheme,
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(host);
    fit.fit();
    terminal.focus();
    terminalRef.value = terminal;
    fitRef.value = fit;

    const pasteClipboardText = (text: string | null) => {
      if (text !== null && text !== "" && terminalRef.value === terminal) {
        terminal.paste(text);
      }
    };

    if (currentDesktop?.platform === "win32") {
      terminal.attachCustomKeyEventHandler((event) => {
        const controlShortcut =
          event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey;
        if (controlShortcut && event.code === "KeyC" && terminal.hasSelection()) {
          event.preventDefault();
          void currentDesktop.terminal
            .writeClipboardText(terminal.getSelection())
            .then(() => {
              if (terminalRef.value === terminal) {
                terminal.clearSelection();
              }
            })
            .catch(showError);
          return false;
        }
        if (controlShortcut && event.code === "KeyV") {
          event.preventDefault();
          void currentDesktop.terminal
            .readClipboardText()
            .then(pasteClipboardText)
            .catch(showError);
          return false;
        }
        return true;
      });
    }

    const handleContextMenu = (event: MouseEvent) => {
      if (currentDesktop === null) {
        return;
      }
      event.preventDefault();
      void currentDesktop.terminal
        .openContextMenu(terminal.getSelection())
        .then((result) => {
          if (result?.action === "copy") {
            if (terminalRef.value === terminal) {
              terminal.clearSelection();
            }
          } else if (result?.action === "paste") {
            pasteClipboardText(result.text);
          }
        })
        .catch(showError)
        .finally(() => {
          if (terminalRef.value === terminal) {
            terminal.focus();
          }
        });
    };
    host.addEventListener("contextmenu", handleContextMenu);

    let ready = false;
    let lastStatus: string | null = null;
    const stream = currentApi.openBidirectionalStream(
      StartedService.method.startTailscaleSSHSession,
      {
        onMessage: (message) => {
          switch (message.message.case) {
            case "authBanner": {
              const bannerMessage = message.message.value.message.trim();
              if (bannerMessage !== "") {
                if (!banner.value) {
                  banner.value = bannerMessage;
                } else if (!banner.value.includes(bannerMessage)) {
                  banner.value = `${banner.value}\n\n${bannerMessage}`;
                }
              }
              break;
            }
            case "ready":
              ready = true;
              lastStatus = null;
              emit("statusLine", null);
              connecting.value = false;
              banner.value = null;
              break;
            case "output":
              terminal.write(message.message.value.data);
              break;
            case "exit": {
              const exit = message.message.value;
              let text = t("Session exited with code {code}", { code: exit.exitCode });
              if (exit.signal !== "") {
                text += ` ${t("(signal {signal})", { signal: exit.signal })}`;
              }
              if (exit.errorMessage !== "") {
                text += `: ${exit.errorMessage}`;
              }
              lastStatus = text;
              emit("statusLine", text);
              connecting.value = false;
              emit("exit", exit.exitCode === 0 && exit.errorMessage === "");
              break;
            }
            case "error":
              lastStatus = message.message.value.message;
              emit("statusLine", lastStatus);
              connecting.value = false;
              break;
          }
        },
        onEnd: (status, error) => {
          if (status && status.code !== 0) {
            emit(
              "statusLine",
              status.message || t("Stream ended with status {code}", { code: status.code }),
            );
          } else if (error && !ready) {
            emit("statusLine", error);
          } else {
            emit("statusLine", lastStatus ?? t("Session closed"));
          }
          connecting.value = false;
          terminal.options.cursorBlink = false;
        },
      },
    );

    stream.send({
      message: {
        case: "start",
        value: {
          endpointTag: currentSession.endpointTag,
          peerAddress: currentSession.peerAddress,
          username: currentSession.username,
          terminalType: currentSession.terminalType,
          columns: terminal.cols,
          rows: terminal.rows,
          hostKeys: currentSession.hostKeys,
        },
      },
    });

    const encoder = new TextEncoder();
    const sendRaw = (text: string) => {
      stream.send({
        message: {
          case: "input",
          value: { data: encoder.encode(text) },
        },
      });
    };
    sendRawFn = sendRaw;

    const dataSubscription = terminal.onData((data) => {
      const mods = modifiers.value;
      if (hasActiveModifier(mods)) {
        sendRaw(encodeText(data, mods));
        modifiers.value = consumeArmed(mods);
      } else {
        sendRaw(String(data));
      }
    });
    const resizeSubscription = terminal.onResize((size) => {
      stream.send({
        message: {
          case: "resize",
          value: { columns: size.cols, rows: size.rows },
        },
      });
    });
    const titleSubscription = terminal.onTitleChange((title) => {
      emit("titleChange", title);
    });
    const resizeObserver = new ResizeObserver(() => {
      if (host.clientWidth > 0 && host.clientHeight > 0) {
        fit.fit();
      }
    });
    resizeObserver.observe(host);

    onCleanup(() => {
      host.removeEventListener("contextmenu", handleContextMenu);
      resizeObserver.disconnect();
      dataSubscription.dispose();
      resizeSubscription.dispose();
      titleSubscription.dispose();
      stream.close();
      terminal.dispose();
      terminalRef.value = null;
      fitRef.value = null;
      sendRawFn = null;
    });
  },
  { immediate: true, flush: "post" },
);

watch(
  () => active,
  (isActive) => {
    if (!isActive) {
      return;
    }
    const host = hostEl.value;
    if (host && host.clientWidth > 0 && host.clientHeight > 0) {
      fitRef.value?.fit();
    }
    terminalRef.value?.focus();
  },
  { flush: "post" },
);

watch(
  () => [terminalRef.value, config.value, scheme.value] as const,
  ([terminal, currentConfig, currentSchemeValue], _prev, onCleanup) => {
    if (!terminal) {
      return;
    }
    terminal.options.fontFamily = terminalFontFamily(currentConfig);
    terminal.options.fontSize = terminalFontSize(currentConfig);
    let cancelled = false;
    void resolveTheme(currentConfig, currentSchemeValue).then((theme) => {
      if (cancelled) {
        return;
      }
      const term = terminalRef.value;
      if (!term || term !== terminal) {
        return;
      }
      term.options.theme = theme;
      activeTheme.value = theme;
      fitRef.value?.fit();
    });
    onCleanup(() => {
      cancelled = true;
    });
  },
  { immediate: true },
);

function handleModifier(mod: ModKey) {
  const now = Date.now();
  const doubleTap = now - armedAt[mod] < 300;
  armedAt[mod] = now;
  modifiers.value = armModifier(modifiers.value, mod, doubleTap);
  terminalRef.value?.focus();
}

function handleKey(key: TerminalKey) {
  const mods = modifiers.value;
  let seq: string | null = null;
  if (key.kind === "special") {
    seq = encodeSpecial(key.id, mods);
  } else if (key.kind === "text") {
    seq = encodeText(key.char, mods);
  }
  if (seq !== null) {
    sendRawFn?.(seq);
  }
  modifiers.value = consumeArmed(mods);
  terminalRef.value?.focus();
}

function handlePaste() {
  const readText =
    desktop.value?.terminal.readClipboardText() ?? navigator.clipboard?.readText();
  if (readText) {
    void readText
      .then((text) => {
        if (text) {
          terminalRef.value?.paste(text);
        }
      })
      .catch(showError);
  }
  modifiers.value = consumeArmed(modifiers.value);
  terminalRef.value?.focus();
}

const keyboardVisible = computed(() => isMobile.value && keyboardInset.value > 100);
const barVisible = computed(
  () => active && (keyboardVisible.value || (config.value.symbolBarAlwaysShow && !isMobile.value)),
);
const barFloating = computed(() => barVisible.value && keyboardVisible.value);

const wrapStyle = computed<CSSProperties | undefined>(() => {
  const style: CSSProperties = {};
  if (activeTheme.value.background) {
    style.background = activeTheme.value.background;
  }
  if (barFloating.value) {
    style.paddingBottom = `calc(${keyboardInset.value + SYMBOL_BAR_HEIGHT + 8}px + env(safe-area-inset-bottom, 0px))`;
  }
  return Object.keys(style).length > 0 ? style : undefined;
});
</script>

<template>
  <TerminalSessionLayout
    :active="active"
    :wrap-style="wrapStyle"
    :connecting="connecting"
    :banner="banner"
    :connecting-label="t('Connecting...')"
    :bar-visible="barVisible"
    :bar-floating="barFloating"
    :keyboard-inset="keyboardInset"
    :modifiers="modifiers"
    @host-el="hostEl = $event"
    @modifier="handleModifier"
    @key="handleKey"
    @paste="handlePaste"
  />
</template>
