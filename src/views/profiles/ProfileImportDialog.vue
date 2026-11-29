<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";

import { navigate } from "../../app/context";
import type { DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog } from "../../components/ui";
import CreateProfileDialog, { type CreateProfileInitial } from "./CreateProfileDialog.vue";

export interface ProfileImportRequest {
  fileName: string;
  data: Uint8Array;
}

const props = withDefaults(
  defineProps<{
    host: DesktopHost;
    request: ProfileImportRequest | null;
    modelValue?: boolean;
  }>(),
  {
    modelValue: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  close: [];
}>();

const { t } = useI18n();
const busy = ref(false);
const decodedName = ref<string | null>(null);
const activeRequest = shallowRef<ProfileImportRequest | null>(props.request);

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

const createOpen = computed(
  () => props.modelValue && props.request !== null && isConfiguration.value,
);
const confirmOpen = computed(
  () =>
    props.modelValue &&
    props.request !== null &&
    !isConfiguration.value &&
    decodedName.value !== null,
);

function closeDialog() {
  emit("update:modelValue", false);
  emit("close");
}

function onChildUpdate(next: boolean) {
  if (!next) {
    closeDialog();
  }
}

watch(
  [() => props.modelValue, () => props.request, () => props.host],
  ([open, request, host], _prev, onCleanup) => {
    if (!open || request === null) {
      busy.value = false;
      return;
    }
    activeRequest.value = request;
    busy.value = false;
    decodedName.value = null;

    if (request.fileName.toLowerCase().endsWith(".json")) {
      return;
    }

    let stale = false;
    onCleanup(() => {
      stale = true;
    });

    host.profiles
      .decodeData(request.data)
      .then((decoded) => {
        if (!stale) {
          decodedName.value = decoded.name || request.fileName.replace(/\.bpf$/i, "");
        }
      })
      .catch((error: unknown) => {
        if (!stale) {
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
  busy.value = true;
  props.host.profiles
    .importData(current.fileName, current.data)
    .then(() => {
      closeDialog();
      navigate("overview");
    })
    .catch(showError)
    .finally(() => {
      busy.value = false;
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
