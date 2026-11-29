<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { MiuixInput, MiuixSwitch } from "miuix-vue";

import type { DesktopHost, DesktopProfileType } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, AppField, AppSelect, type SelectOption } from "../../components/ui";

export interface CreateProfileInitial {
  name?: string;
  content?: string;
  type?: DesktopProfileType;
  remoteUrl?: string;
}

const props = withDefaults(
  defineProps<{
    host: DesktopHost;
    modelValue?: boolean;
    title?: string;
    initial?: CreateProfileInitial;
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
const name = ref(props.initial?.name ?? "");
const type = ref<DesktopProfileType>(props.initial?.type ?? "local");
const remoteUrl = ref(props.initial?.remoteUrl ?? "");
const autoUpdate = ref(true);
const interval = ref("60");
const busy = ref(false);

function resetFromInitial() {
  name.value = props.initial?.name ?? "";
  type.value = props.initial?.type ?? "local";
  remoteUrl.value = props.initial?.remoteUrl ?? "";
  autoUpdate.value = true;
  interval.value = "60";
  busy.value = false;
}

watch(
  () => [props.modelValue, props.initial] as const,
  ([open]) => {
    if (open) {
      resetFromInitial();
    }
  },
);

const typeOptions = computed<SelectOption<DesktopProfileType>[]>(() => [
  { value: "local", label: t("Local") },
  { value: "remote", label: t("Remote") },
]);

const valid = computed(
  () => name.value.trim() !== "" && (type.value === "local" || remoteUrl.value.trim() !== ""),
);

function closeDialog() {
  emit("update:modelValue", false);
  emit("close");
}

function onDialogUpdate(next: boolean) {
  if (!next) {
    closeDialog();
  }
}

function create() {
  if (!valid.value || busy.value) {
    return;
  }
  busy.value = true;
  props.host.profiles
    .create({
      name: name.value.trim(),
      type: type.value,
      content: type.value === "local" ? props.initial?.content : undefined,
      remoteUrl: type.value === "remote" ? remoteUrl.value.trim() : undefined,
      autoUpdate: type.value === "remote" ? autoUpdate.value : false,
      autoUpdateIntervalMinutes: type.value === "remote" ? Number(interval.value) || 60 : undefined,
    })
    .then(closeDialog)
    .catch(showError)
    .finally(() => {
      busy.value = false;
    });
}
</script>

<template>
  <AppDialog
    :model-value="modelValue"
    :title="title ?? t('New Profile')"
    @update:model-value="onDialogUpdate"
  >
    <AppField :label="t('Name')">
      <MiuixInput v-model="name" />
    </AppField>

    <AppField :label="t('Type')">
      <template #default="{ id }">
        <AppSelect :id="id" v-model="type" :options="typeOptions" />
      </template>
    </AppField>

    <template v-if="type === 'remote'">
      <AppField :label="t('URL')">
        <MiuixInput v-model="remoteUrl" placeholder="https://" />
      </AppField>

      <div class="toggle-line">
        <span>{{ t("Auto Update") }}</span>
        <MiuixSwitch v-model="autoUpdate" :aria-label="t('Auto Update')" />
      </div>

      <AppField :label="t('Auto Update Interval')">
        <template #default="{ id }">
          <input
            :id="id"
            v-model="interval"
            class="input"
            type="number"
            min="15"
            :placeholder="t('In Minutes')"
          />
        </template>
      </AppField>
    </template>

    <div class="row-actions dialog-actions">
      <AppButton @click="closeDialog">
        {{ t("Cancel") }}
      </AppButton>
      <AppButton variant="primary" :disabled="!valid || busy" @click="create">
        {{ t("Create") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
