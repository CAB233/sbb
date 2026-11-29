<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { createServerId, normalizeServerUrl, type Server } from "../../api/config";
import { useI18n } from "../../app/i18n";
import ReachabilityIndicator from "../../components/ReachabilityIndicator.vue";
import { AppButton, AppDialog, AppField, SecretInput } from "../../components/ui";
import { useServerReachability } from "../../components/useServerReachability";
import styles from "../SettingsView.module.css";

const props = withDefaults(
  defineProps<{
    modelValue?: boolean;
    server: Server | null;
    canDelete: boolean;
  }>(),
  {
    modelValue: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [open: boolean];
  save: [server: Server];
  delete: [id: string];
  close: [];
}>();

const { t } = useI18n();
const name = ref("");
const url = ref("");
const secret = ref("");

watch(
  () => [props.modelValue, props.server] as const,
  ([open, server]) => {
    if (open) {
      name.value = server?.name ?? "";
      url.value = server?.url ?? "";
      secret.value = server?.secret ?? "";
    }
  },
  { immediate: true },
);

const reachability = useServerReachability(
  () => (props.modelValue ? url.value : ""),
  () => secret.value,
);

const normalizedUrl = computed(() => normalizeServerUrl(url.value));
const valid = computed(() => normalizedUrl.value !== "");

function close() {
  emit("update:modelValue", false);
  emit("close");
}

function onUpdateModelValue(next: boolean) {
  if (!next) {
    close();
  }
}

function onSubmit() {
  if (!valid.value) {
    return;
  }
  emit("save", {
    id: props.server?.id ?? createServerId(),
    name: name.value.trim(),
    url: normalizedUrl.value,
    secret: secret.value,
  });
}

function onDelete() {
  if (props.server !== null) {
    emit("delete", props.server.id);
  }
}
</script>

<template>
  <AppDialog
    :model-value="modelValue"
    :title="server ? t('Edit Server') : t('New Server')"
    @update:model-value="onUpdateModelValue"
  >
    <form @submit.prevent="onSubmit">
      <AppField v-slot="{ id }" :label="t('Name')">
        <input
          :id="id"
          v-model="name"
          class="input"
          :placeholder="t('Optional')"
        />
      </AppField>

      <AppField v-slot="{ id }" :label="t('URL')">
        <input
          :id="id"
          v-model="url"
          class="input"
          :placeholder="t('Required')"
        />
      </AppField>

      <AppField v-slot="{ id }" :label="t('Secret')">
        <SecretInput
          :id="id"
          v-model="secret"
          :placeholder="t('Optional')"
        />
      </AppField>

      <ReachabilityIndicator :reachability="reachability" :url="url" />

      <div class="row-actions dialog-actions">
        <AppButton
          v-if="server && canDelete"
          variant="danger"
          :class="styles.deleteAction"
          @click="onDelete"
        >
          {{ t("Delete") }}
        </AppButton>
        <AppButton @click="close">
          {{ t("Cancel") }}
        </AppButton>
        <AppButton variant="primary" type="submit" :disabled="!valid">
          {{ t("Save") }}
        </AppButton>
      </div>
    </form>
  </AppDialog>
</template>
