<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";

import { navigate } from "../../app/context";
import type { DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog } from "../../components/ui";
import CreateProfileDialog, { type CreateProfileInitial } from "./CreateProfileDialog.vue";

defineOptions({ inheritAttrs: false });

export interface ProfileImportRequest {
  fileName: string;
  data: Uint8Array;
}

const { host, request } = defineProps<{
  host: DesktopHost;
  request: ProfileImportRequest | null;
}>();

const model = defineModel<boolean>({ default: true });

const emit = defineEmits<{
  close: [];
}>();

const { t } = useI18n();
const busy = shallowRef(false);
const decodedName = shallowRef<string | null>(null);
const activeRequest = shallowRef<ProfileImportRequest | null>(request);

let unmounted = false;
onBeforeUnmount(() => {
  unmounted = true;
});

const isConfiguration = computed(
  () => activeRequest.value !== null && activeRequest.value.fileName.toLowerCase().endsWith(".json"),
);

const jsonInitial = computed<CreateProfileInitial | undefined>(() => {
  const current = activeRequest.value;
  if (current === null || !isConfiguration.value) {
    return undefined;
  }
  return {
    name: current.fileName.slice(0, -".json".length),
    content: new TextDecoder().decode(current.data),
  };
});

const createOpen = computed(() => model.value && request !== null && isConfiguration.value);
const confirmOpen = computed(
  () => model.value && request !== null && !isConfiguration.value && decodedName.value !== null,
);

function closeDialog() {
  model.value = false;
  emit("close");
}

function onChildUpdate(next: boolean) {
  if (!next) {
    closeDialog();
  }
}

watch(
  [model, () => request, () => host] as const,
  ([open, nextRequest, currentHost], _prev, onCleanup) => {
    if (!open || nextRequest === null) {
      busy.value = false;
      return;
    }
    activeRequest.value = nextRequest;
    busy.value = false;
    decodedName.value = null;

    if (nextRequest.fileName.toLowerCase().endsWith(".json")) {
      return;
    }

    let stale = false;
    onCleanup(() => {
      stale = true;
    });

    currentHost.profiles
      .decodeData(nextRequest.data)
      .then((decoded) => {
        if (!stale && !unmounted) {
          decodedName.value = decoded.name || nextRequest.fileName.replace(/\.bpf$/i, "");
        }
      })
      .catch((error: unknown) => {
        if (!stale && !unmounted) {
          showError(error);
          closeDialog();
        }
      });
  },
  { immediate: true },
);

function importProfile() {
  const current = activeRequest.value;
  if (current === null || busy.value) {
    return;
  }
  const currentHost = host;
  busy.value = true;
  currentHost.profiles
    .importData(current.fileName, current.data)
    .then(() => {
      if (!unmounted) {
        closeDialog();
        navigate("overview");
      }
    })
    .catch((error: unknown) => {
      if (!unmounted && host === currentHost) {
        showError(error);
      }
    })
    .finally(() => {
      if (!unmounted && host === currentHost) {
        busy.value = false;
      }
    });
}
</script>

<template>
  <CreateProfileDialog
    :model-value="createOpen"
    :host="host"
    :initial="jsonInitial"
    @update:model-value="onChildUpdate"
  />

  <AppDialog
    :model-value="confirmOpen"
    :title="t('Import Profile')"
    @update:model-value="onChildUpdate"
  >
    <p class="dialog-message">
      {{ t("Are you sure to import profile {name}?", { name: decodedName ?? "" }) }}
    </p>
    <div class="row-actions dialog-actions">
      <AppButton :disabled="busy" @click="closeDialog">
        {{ t("Cancel") }}
      </AppButton>
      <AppButton variant="primary" :disabled="busy" @click="importProfile">
        {{ t("Import") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
