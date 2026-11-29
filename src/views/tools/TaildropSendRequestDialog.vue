<script setup lang="ts">
import { computed, ref, shallowRef, watchEffect } from "vue";
import { MiuixSmallTitle } from "miuix-vue";

import type { StreamSnapshot } from "../../api/stream";
import { navigate, useApi } from "../../app/context";
import type { DesktopHost, DesktopTaildropFile } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, AppSpinner, StateDot } from "../../components/ui";
import {
  ServiceStatus_Type,
  type ServiceStatus,
  type TailscaleEndpointStatus,
  type TailscalePeer,
} from "../../gen/daemon/started_service_pb";
import { startDesktopTaildropSend } from "../../lib/taildropSend";
import { allPeers, peerDisplayName } from "../../lib/tailscaleSSH";
import styles from "../TaildropView.module.css";
import { taildropPath } from "../TaildropView";

const props = defineProps<{
  host: DesktopHost;
}>();

const api = useApi();
const { t } = useI18n();

const open = ref(false);
const files = shallowRef<DesktopTaildropFile[]>([]);

watchEffect((onCleanup) => {
  const unsubscribe = props.host.onTaildropSendRequested((requested) => {
    files.value = requested;
    open.value = true;
  });
  onCleanup(unsubscribe);
});

const serviceStatus = shallowRef<StreamSnapshot<{ status: ServiceStatus | null }>>({
  phase: "connecting",
  data: { status: null },
});

const tailscale = shallowRef<
  StreamSnapshot<{ endpoints: TailscaleEndpointStatus[]; loaded: boolean }>
>({
  phase: "connecting",
  data: { endpoints: [], loaded: false },
});

watchEffect((onCleanup) => {
  if (!open.value) {
    return;
  }
  const currentApi = api.value;
  serviceStatus.value = currentApi.serviceStatus.getSnapshot();
  tailscale.value = currentApi.tailscale.getSnapshot();
  const unsubStatus = currentApi.serviceStatus.subscribe(() => {
    serviceStatus.value = currentApi.serviceStatus.getSnapshot();
  });
  const unsubTailscale = currentApi.tailscale.subscribe(() => {
    tailscale.value = currentApi.tailscale.getSnapshot();
  });
  onCleanup(() => {
    unsubStatus();
    unsubTailscale();
  });
});

const started = computed(
  () => serviceStatus.value.data.status?.status === ServiceStatus_Type.STARTED,
);

const targets = computed(() =>
  tailscale.value.data.endpoints
    .filter((endpoint) => endpoint.canShareFiles)
    .map((endpoint) => ({
      endpoint,
      peers: allPeers(endpoint).filter((peer) => peer.online && peer.canReceiveFiles),
    }))
    .filter((target) => target.peers.length > 0),
);

function startSending(tag: string, peer: TailscalePeer) {
  startDesktopTaildropSend(
    api.value,
    props.host,
    tag,
    peer.stableID,
    peerDisplayName(peer),
    files.value,
  );
  navigate(taildropPath(tag));
  open.value = false;
}
</script>

<template>
  <AppDialog v-model="open" title="Taildrop">
    <div v-if="!started" :class="styles.emptyHint">
      {{ t("The sing-box service is not running") }}
    </div>
    <div v-else-if="!tailscale.data.loaded" :class="styles.dialogBusy">
      <AppSpinner />
    </div>
    <div v-else-if="targets.length === 0" :class="styles.emptyHint">
      {{ t("No devices can receive files") }}
    </div>
    <template v-else>
      <template v-for="{ endpoint, peers } in targets" :key="endpoint.endpointTag">
        <MiuixSmallTitle
          v-if="targets.length > 1"
          :text="endpoint.networkName || endpoint.endpointTag"
        />
        <button
          v-for="peer in peers"
          :key="`${endpoint.endpointTag}:${peer.stableID}`"
          type="button"
          class="peer-row"
          @click="startSending(endpoint.endpointTag, peer)"
        >
          <StateDot tone="good" />
          <span class="peer-name">{{ peerDisplayName(peer) }}</span>
          <span class="peer-address">{{ peer.tailscaleIPs[0] ?? "" }}</span>
        </button>
      </template>
    </template>

    <div class="row-actions dialog-actions">
      <AppButton @click="open = false">{{ t("Cancel") }}</AppButton>
    </div>
  </AppDialog>
</template>
