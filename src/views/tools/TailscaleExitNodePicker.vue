<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import { useApi } from "../../app/context";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AdaptiveModal, AppIcon, SearchInput, StateDot } from "../../components/ui";
import type { TailscaleEndpointStatus, TailscalePeer } from "../../gen/daemon/started_service_pb";
import { peerDisplayName } from "../../lib/tailscaleSSH";
import styles from "../TailscaleView.module.css";

const open = defineModel<boolean>({ default: false });

const { endpoint, candidates } = defineProps<{
  endpoint: TailscaleEndpointStatus | undefined;
  candidates: TailscalePeer[];
}>();

const api = useApi();
const { t } = useI18n();
const search = shallowRef("");

watch(open, (isOpen) => {
  if (isOpen) {
    search.value = "";
  }
});

const currentExitNodeID = computed(() => endpoint?.exitNode?.stableID ?? "");

const filteredCandidates = computed(() => {
  const query = search.value.trim().toLowerCase();
  return candidates.filter(
    (peer) =>
      query === "" ||
      peerDisplayName(peer).toLowerCase().includes(query) ||
      peer.hostName.toLowerCase().includes(query) ||
      peer.dnsName.toLowerCase().includes(query) ||
      peer.tailscaleIPs.some((address) => address.includes(query)),
  );
});

function selectExitNode(stableID: string) {
  open.value = false;
  if (!endpoint) {
    return;
  }
  void api.value.setTailscaleExitNode(endpoint.endpointTag, stableID).catch(showError);
}
</script>

<template>
  <AdaptiveModal v-model="open" :title="t('Exit node')">
    <div :class="styles.pickerSearch">
      <SearchInput v-model="search" />
    </div>
    <div :class="styles.pickerList">
      <button type="button" class="peer-row" @click="selectExitNode('')">
        <span class="peer-name">{{ t("Disabled") }}</span>
        <span v-if="currentExitNodeID === ''" class="badges">
          <AppIcon name="check" :size="14" />
        </span>
      </button>
      <button
        v-for="peer in filteredCandidates"
        :key="peer.stableID"
        type="button"
        class="peer-row"
        @click="selectExitNode(peer.stableID)"
      >
        <StateDot :tone="peer.online ? 'good' : undefined" />
        <span class="peer-name">{{ peerDisplayName(peer) }}</span>
        <span class="peer-address">{{ peer.tailscaleIPs[0] ?? "" }}</span>
        <span v-if="currentExitNodeID === peer.stableID" class="badges">
          <AppIcon name="check" :size="14" />
        </span>
      </button>
    </div>
  </AdaptiveModal>
</template>
