import { ref, toValue, type MaybeRefOrGetter, type Ref } from "vue";

import { navigate, useApi } from "../app/context";
import { useLocalDesktopHost } from "../app/desktop";
import type { TailscalePeer } from "../gen/daemon/started_service_pb";
import { startDesktopTaildropSend, startTaildropSend } from "../lib/taildropSend";
import { peerDisplayName } from "../lib/tailscaleSSH";

export { default as TaildropNavBadge } from "./tools/TaildropNavBadge.vue";
export { default as TaildropSendRequestDialog } from "./tools/TaildropSendRequestDialog.vue";
export { default as TaildropView } from "./tools/TaildropView.vue";

export function taildropPath(tag: string): string {
  return `tools/tailscale/${encodeURIComponent(tag)}/taildrop`;
}

export interface UseTaildropSendReturn {
  inputRef: Ref<HTMLInputElement | null>;
  send: (peer: TailscalePeer, files: File[]) => void;
  pick: (peer: TailscalePeer) => void;
  onInputChange: (event: Event) => void;
}

export function useTaildropSend(tag: MaybeRefOrGetter<string>): UseTaildropSendReturn {
  const api = useApi();
  const host = useLocalDesktopHost();
  const inputRef = ref<HTMLInputElement | null>(null);
  let targetPeer: TailscalePeer | null = null;

  const send = (peer: TailscalePeer, files: File[]) => {
    if (files.length === 0) {
      return;
    }
    const endpointTag = toValue(tag);
    const localHost = host.value;
    if (localHost !== null) {
      const local = files
        .map((file) => ({
          name: file.name,
          size: file.size,
          path: localHost.taildrop.pathForFile(file),
        }))
        .filter((file) => file.path !== "");
      startDesktopTaildropSend(
        api.value,
        localHost,
        endpointTag,
        peer.stableID,
        peerDisplayName(peer),
        local,
      );
    } else {
      startTaildropSend(api.value, endpointTag, peer.stableID, peerDisplayName(peer), files);
    }
    navigate(taildropPath(endpointTag));
  };

  const pick = (peer: TailscalePeer) => {
    const input = inputRef.value;
    if (!input) {
      return;
    }
    targetPeer = peer;
    input.value = "";
    input.click();
  };

  const onInputChange = (event: Event) => {
    const peer = targetPeer;
    targetPeer = null;
    if (peer) {
      const target = event.target as HTMLInputElement | null;
      send(peer, Array.from(target?.files ?? []));
    }
  };

  return { inputRef, send, pick, onInputChange };
}
