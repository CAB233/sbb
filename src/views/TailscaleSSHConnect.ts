import {
  computed,
  shallowReadonly,
  shallowRef,
  toValue,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from "vue";

import { navigate, useIsMobile } from "../app/context";
import { useDesktopHost } from "../app/desktop";
import type { TailscalePeer } from "../gen/daemon/started_service_pb";
import {
  buildSSHSession,
  loadSSHPrefs,
  saveSSHPrefs,
  sshSessionPath,
  type SSHSessionOptions,
} from "../lib/tailscaleSSH";

const sshPrefsVersion = shallowRef(0);

export function isSSHRemembered(stableID: string): boolean {
  void sshPrefsVersion.value;
  return loadSSHPrefs()[stableID]?.remember ?? false;
}

export interface UseTailscaleSSHReturn {
  promptOpen: Readonly<Ref<boolean>>;
  promptPeer: Readonly<ShallowRef<TailscalePeer | null>>;
  mobileSession: Readonly<ShallowRef<SSHSessionOptions | null>>;
  activeTag: ComputedRef<string>;
  connect: (peer: TailscalePeer, overrideTag?: string) => void;
  prompt: (peer: TailscalePeer, overrideTag?: string) => void;
  setPromptOpen: (open: boolean) => void;
  cancelPrompt: () => void;
  confirmPrompt: (username: string, terminalType: string, remember: boolean) => void;
  closeMobileSession: () => void;
}

export function useTailscaleSSH(tag: MaybeRefOrGetter<string> = ""): UseTailscaleSSHReturn {
  const desktop = useDesktopHost();
  const isMobile = useIsMobile();
  const promptOpen = shallowRef(false);
  const promptPeer = shallowRef<TailscalePeer | null>(null);
  const mobileSession = shallowRef<SSHSessionOptions | null>(null);
  const overrideTagRef = shallowRef<string | null>(null);
  const activeTag = computed(() => overrideTagRef.value ?? toValue(tag));

  const openSession = (
    endpointTag: string,
    peer: TailscalePeer,
    username: string,
    terminalType: string,
  ) => {
    const path = sshSessionPath(endpointTag, peer.stableID, username, terminalType);
    if (desktop.value) {
      desktop.value.terminal.openWindow(path);
      return;
    }
    if (isMobile.value) {
      overrideTagRef.value = endpointTag === toValue(tag) ? null : endpointTag;
      mobileSession.value = buildSSHSession(endpointTag, peer, username, terminalType);
      return;
    }
    const url = new URL(location.href);
    url.hash = `#/${path}`;
    if (!window.open(url.toString(), "_blank", "width=960,height=640")) {
      navigate(path);
    }
  };

  const prompt = (peer: TailscalePeer, overrideTag?: string) => {
    overrideTagRef.value = overrideTag ?? null;
    promptPeer.value = peer;
    promptOpen.value = true;
  };

  const connect = (peer: TailscalePeer, overrideTag?: string) => {
    const endpointTag = overrideTag ?? toValue(tag);
    const peerPrefs = loadSSHPrefs()[peer.stableID];
    if (peerPrefs?.remember) {
      openSession(endpointTag, peer, peerPrefs.username, peerPrefs.terminalType);
    } else {
      prompt(peer, overrideTag);
    }
  };

  const setPromptOpen = (open: boolean) => {
    promptOpen.value = open;
  };

  const cancelPrompt = () => {
    promptOpen.value = false;
  };

  const confirmPrompt = (username: string, terminalType: string, remember: boolean) => {
    const peer = promptPeer.value;
    if (!peer) {
      return;
    }
    saveSSHPrefs(peer.stableID, { username, terminalType, remember });
    sshPrefsVersion.value += 1;
    promptOpen.value = false;
    openSession(activeTag.value, peer, username, terminalType);
  };

  const closeMobileSession = () => {
    mobileSession.value = null;
    overrideTagRef.value = null;
  };

  return {
    promptOpen: shallowReadonly(promptOpen),
    promptPeer: shallowReadonly(promptPeer),
    mobileSession: shallowReadonly(mobileSession),
    activeTag,
    connect,
    prompt,
    setPromptOpen,
    cancelPrompt,
    confirmPrompt,
    closeMobileSession,
  };
}
