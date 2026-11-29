<script setup lang="ts">
import { computed } from "vue";

import { useStream } from "../../api/stream";
import { useApi } from "../../app/context";
import { Badge } from "../../components/ui";
import { useTaildropSendFailures } from "../../lib/taildropSend";

const api = useApi();
const tailscale = useStream(() => api.value.tailscale);
const failed = useTaildropSendFailures(api);

const count = computed(() =>
  tailscale.value.data.endpoints.reduce((total, endpoint) => total + endpoint.unreadFileCount, 0),
);
</script>

<template>
  <Badge v-if="failed.length > 0" tone="danger">!</Badge>
  <Badge v-else-if="count > 0" tone="accent">{{ count }}</Badge>
</template>
