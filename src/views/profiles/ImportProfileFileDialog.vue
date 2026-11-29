<script setup lang="ts">
import { shallowRef, watchEffect } from "vue";

import type { DesktopHost } from "../../app/desktop";
import ProfileImportDialog, { type ProfileImportRequest } from "./ProfileImportDialog.vue";

const { host } = defineProps<{
  host: DesktopHost;
}>();

const request = shallowRef<ProfileImportRequest | null>(null);
const open = shallowRef(false);

watchEffect((onCleanup) => {
  const unsubscribe = host.onImportProfileFile((value) => {
    request.value = value;
    open.value = true;
  });
  onCleanup(unsubscribe);
});
</script>

<template>
  <ProfileImportDialog v-model="open" :host="host" :request="request" />
</template>
