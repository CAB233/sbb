import { ref, shallowRef, toValue, type MaybeRefOrGetter, type Ref, type ShallowRef } from "vue";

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

export interface UseTailscaleSSHReturn {
  promptOpen: Ref<boolean>;
  promptPeer: ShallowRef<TailscalePeer | null>;
  mobileSession: ShallowRef<SSHSessionOptions | null>;
  activeTag: Ref<string>;
  connect: (peer: TailscalePeer, overrideTag?: string) => void;
  prompt: (peer: TailscalePeer, overrideTag?: string) => void;
  cancelPrompt: () => void;
  confirmPrompt: (username: string, terminalType: string, remember: boolean) => void;
  closeMobileSession: () => void;
}

export function useTailscaleSSH(tag: MaybeRefOrGetter<string> = ""): UseTailscaleSSHReturn {
  const desktop = useDesktopHost();
  const isMobile = useIsMobile();
  const promptOpen = ref(false);
  const promptPeer = shallowRef<TailscalePeer | null>(null);
  const mobileSession = shallowRef<SSHSessionOptions | null>(null);
  const activeTag = ref(toValue(tag));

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
      activeTag.value = endpointTag;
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
    activeTag.value = overrideTag ?? toValue(tag);
    promptPeer.value = peer;
    promptOpen.value = true;
  };

  const connect = (peer: TailscalePeer, overrideTag?: string) => {
    const endpointTag = overrideTag ?? toValue(tag);
    const peerPrefs = loadSSHPrefs()[peer.stableID];
    if (peerPrefs?.remember) {
      openSession(endpointTag, peer, peerPrefs.username, peerPrefs.terminalType);
    } else {
      prompt(peer, endpointTag);
    }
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
    promptOpen.value = false;
    openSession(activeTag.value, peer, username, terminalType);
  };

  const closeMobileSession = () => {
    mobileSession.value = null;
  };

  return {
    promptOpen,
    promptPeer,
    mobileSession,
    activeTag,
    connect,
    prompt,
    cancelPrompt,
    confirmPrompt,
    closeMobileSession,
  };
}
