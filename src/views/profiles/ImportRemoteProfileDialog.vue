<script setup lang="ts">
import { computed, shallowRef, watchEffect } from "vue";

import { navigate } from "../../app/context";
import type { DesktopHost } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog } from "../../components/ui";
import CreateProfileDialog, { type CreateProfileInitial } from "./CreateProfileDialog.vue";

defineOptions({ inheritAttrs: false });

interface RemoteProfileRequest {
  name: string;
  url: string;
}

const { host } = defineProps<{
  host: DesktopHost;
}>();

const { t } = useI18n();
const request = shallowRef<RemoteProfileRequest | null>(null);
const open = shallowRef(false);
const confirmed = shallowRef(false);

watchEffect((onCleanup) => {
  const unsubscribe = host.onImportRemoteProfile((value) => {
    request.value = value;
    confirmed.value = false;
    open.value = true;
  });
  onCleanup(unsubscribe);
});

const confirmOpen = computed(() => open.value && request.value !== null && !confirmed.value);
const createOpen = computed(() => open.value && request.value !== null && confirmed.value);

const downloadHost = computed(() => {
  const current = request.value;
  if (current === null) {
    return "";
  }
  try {
    return new URL(current.url).host;
  } catch {
    return current.url;
  }
});

const createInitial = computed<CreateProfileInitial | undefined>(() => {
  const current = request.value;
  if (current === null) {
    return undefined;
  }
  return {
    name: current.name,
    type: "remote",
    remoteUrl: current.url,
  };
});

function closeAll() {
  open.value = false;
  confirmed.value = false;
}

function onDialogUpdate(next: boolean) {
  if (!next) {
    closeAll();
  }
}

function confirmImport() {
  navigate("overview");
  confirmed.value = true;
}
</script>

<template>
  <AppDialog
    :model-value="confirmOpen"
    :title="t('Import Remote Profile')"
    @update:model-value="onDialogUpdate"
  >
    <p class="dialog-message">
      {{
        t(
          "Are you sure to import remote profile {name}? You will connect to {host} to download the configuration.",
          { name: request?.name ?? "", host: downloadHost },
        )
      }}
    </p>
    <div class="row-actions dialog-actions">
      <AppButton @click="closeAll">
        {{ t("Cancel") }}
      </AppButton>
      <AppButton variant="primary" @click="confirmImport">
        {{ t("Import") }}
      </AppButton>
    </div>
  </AppDialog>

  <CreateProfileDialog
    :model-value="createOpen"
    :host="host"
    :title="t('Import Profile')"
    :initial="createInitial"
    @update:model-value="onDialogUpdate"
  />
</template>
