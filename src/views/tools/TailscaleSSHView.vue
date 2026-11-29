<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import { useStream } from "../../api/stream";
import { useApi } from "../../app/context";
import { useI18n } from "../../app/i18n";
import { EmptyState } from "../../components/ui";
import { allPeers, buildSSHSession, type SSHSessionOptions } from "../../lib/tailscaleSSH";
import TerminalContainer from "./TerminalContainer.vue";

const props = defineProps<{
  tag: string;
  peerID: string;
  username: string;
  terminalType: string;
}>();

const api = useApi();
const { t } = useI18n();
const tailscale = useStream(() => api.value.tailscale);

const endpoint = computed(() =>
  tailscale.value.data.endpoints.find((entry) => entry.endpointTag === props.tag),
);
const peer = computed(() =>
  allPeers(endpoint.value).find((entry) => entry.stableID === props.peerID),
);

const initialSession = shallowRef<SSHSessionOptions | null>(null);
const capturedPeerID = shallowRef<string>("");

watch(
  () => [props.tag, props.peerID, props.username, props.terminalType] as const,
  () => {
    initialSession.value = null;
    capturedPeerID.value = "";
  },
);

watch(
  peer,
  (currentPeer) => {
    if (currentPeer && initialSession.value === null) {
      initialSession.value = buildSSHSession(
        props.tag,
        currentPeer,
        props.username,
        props.terminalType,
      );
      capturedPeerID.value = currentPeer.stableID;
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="page page-full terminal-page">
    <template v-if="!initialSession">
      <div class="page-header">
        <h1 class="page-title">SSH</h1>
      </div>
      <EmptyState v-if="tailscale.data.loaded" icon="terminal">
        {{ t("Peer not found") }}
      </EmptyState>
      <EmptyState v-else>
        {{ t("Loading...") }}
      </EmptyState>
    </template>
    <TerminalContainer
      v-else
      :tag="tag"
      :initial-session="initialSession"
      set-window-title
      :peer-id="capturedPeerID"
    />
  </div>
</template>
