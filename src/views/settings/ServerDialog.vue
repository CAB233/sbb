<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import { createServerId, normalizeServerUrl, type Server } from "../../api/config";
import { useI18n } from "../../app/i18n";
import ReachabilityIndicator from "../../components/ReachabilityIndicator.vue";
import { AppButton, AppDialog, AppField, SecretInput } from "../../components/ui";
import { useServerReachability } from "../../components/useServerReachability";
import styles from "../SettingsView.module.css";

const { server, canDelete } = defineProps<{
  server: Server | null;
  canDelete: boolean;
}>();

const model = defineModel<boolean>({ default: true });

const emit = defineEmits<{
  save: [server: Server];
  delete: [id: string];
  close: [];
}>();

const { t } = useI18n();
const name = shallowRef("");
const url = shallowRef("");
const secret = shallowRef("");

watch(
  () => [model.value, server] as const,
  ([open, nextServer]) => {
    if (open) {
      name.value = nextServer?.name ?? "";
      url.value = nextServer?.url ?? "";
      secret.value = nextServer?.secret ?? "";
    }
  },
  { immediate: true },
);

const reachability = useServerReachability(
  () => (model.value ? url.value : ""),
  () => secret.value,
);

const normalizedUrl = computed(() => normalizeServerUrl(url.value));
const valid = computed(() => normalizedUrl.value !== "");

function close() {
  model.value = false;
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
    id: server?.id ?? createServerId(),
    name: name.value.trim(),
    url: normalizedUrl.value,
    secret: secret.value,
  });
}

function onDelete() {
  if (server !== null) {
    emit("delete", server.id);
  }
}
</script>

<template>
  <AppDialog
    :model-value="model"
    :title="server ? t('Edit Server') : t('New Server')"
    @update:model-value="onUpdateModelValue"
  >
    <form @submit.prevent="onSubmit">
      <AppField :label="t('Name')">
        <template #default="{ id }">
          <input
            :id="id"
            v-model="name"
            class="input"
            :placeholder="t('Optional')"
          />
        </template>
      </AppField>

      <AppField :label="t('URL')">
        <template #default="{ id }">
          <input
            :id="id"
            v-model="url"
            class="input"
            :placeholder="t('Required')"
          />
        </template>
      </AppField>

      <AppField :label="t('Secret')">
        <template #default="{ id }">
          <SecretInput
            :id="id"
            v-model="secret"
            :placeholder="t('Optional')"
          />
        </template>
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
