<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { MiuixInput, MiuixSwitch } from "miuix-vue";

import { formatRelativeTime } from "../../api/format";
import { useNow } from "../../app/context";
import type { DesktopHost, DesktopProfile } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, AppField, AppIcon } from "../../components/ui";
import styles from "../ProfileViews.module.css";

const props = withDefaults(
  defineProps<{
    host: DesktopHost;
    profile: DesktopProfile | null;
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

const { t, language } = useI18n();
const now = useNow(60_000);

const activeProfile = shallowRef<DesktopProfile | null>(props.profile);
const name = ref(props.profile?.name ?? "");
const remoteUrl = ref(props.profile?.remoteUrl ?? "");
const autoUpdate = ref(props.profile?.autoUpdate ?? false);
const interval = ref(String(props.profile?.autoUpdateIntervalMinutes ?? 60));
const confirmingClose = ref(false);
const busy = ref(false);

function resetForm(profile: DesktopProfile) {
  activeProfile.value = profile;
  name.value = profile.name;
  remoteUrl.value = profile.remoteUrl ?? "";
  autoUpdate.value = profile.autoUpdate;
  interval.value = String(profile.autoUpdateIntervalMinutes);
  confirmingClose.value = false;
  busy.value = false;
}

watch(
  () => [props.modelValue, props.profile] as const,
  ([open, profile], prev) => {
    const wasOpen = prev?.[0] ?? false;
    if (!open) {
      confirmingClose.value = false;
      return;
    }
    if (profile === null) {
      return;
    }
    if (!wasOpen || activeProfile.value === null || activeProfile.value.id !== profile.id) {
      resetForm(profile);
    } else {
      activeProfile.value = profile;
    }
  },
  { immediate: true },
);

const isOpen = computed(() => props.modelValue && activeProfile.value !== null && props.profile !== null);

const changed = computed(() => {
  const profile = activeProfile.value;
  if (profile === null) {
    return false;
  }
  return (
    name.value.trim() !== profile.name ||
    (profile.type === "remote" &&
      (remoteUrl.value.trim() !== (profile.remoteUrl ?? "") ||
        autoUpdate.value !== profile.autoUpdate ||
        (Number(interval.value) || profile.autoUpdateIntervalMinutes) !==
          profile.autoUpdateIntervalMinutes))
  );
});

function forceClose() {
  confirmingClose.value = false;
  emit("update:modelValue", false);
  emit("close");
}

function requestClose() {
  if (changed.value) {
    confirmingClose.value = true;
  } else {
    forceClose();
  }
}

function onDialogUpdate(next: boolean) {
  if (!next) {
    requestClose();
  }
}

function save() {
  const profile = activeProfile.value;
  if (profile === null || busy.value || !changed.value || name.value.trim() === "") {
    return;
  }
  busy.value = true;
  props.host.profiles
    .updateMetadata(profile.id, {
      name: name.value.trim(),
      remoteUrl: profile.type === "remote" ? remoteUrl.value.trim() : undefined,
      autoUpdate: autoUpdate.value,
      autoUpdateIntervalMinutes: Number(interval.value) || profile.autoUpdateIntervalMinutes,
    })
    .then(forceClose)
    .catch(showError)
    .finally(() => {
      busy.value = false;
    });
}

function openContentWindow() {
  const profile = activeProfile.value;
  if (profile === null) {
    return;
  }
  props.host.profileEditor.openWindow(profile.id, profile.type === "remote");
}
</script>

<template>
  <AppDialog
    :model-value="isOpen"
    :title="t('Edit Profile')"
    @update:model-value="onDialogUpdate"
  >
    <template v-if="activeProfile !== null">
      <AppField :label="t('Name')">
        <MiuixInput v-model="name" />
      </AppField>

      <AppField :label="t('Type')">
        <MiuixInput
          :model-value="activeProfile.type === 'remote' ? t('Remote') : t('Local')"
          readonly
        />
      </AppField>

      <template v-if="activeProfile.type === 'remote'">
        <AppField :label="t('URL')">
          <MiuixInput v-model="remoteUrl" />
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
            />
          </template>
        </AppField>

        <div v-if="activeProfile.lastUpdated !== undefined" :class="styles.profileMeta">
          <span :class="styles.profileInfoItem">
            <AppIcon name="schedule" :size="12" />
            {{ t("Last Updated") }} · {{ formatRelativeTime(activeProfile.lastUpdated, now, language) }}
          </span>
        </div>
      </template>

      <div class="row-actions dialog-actions">
        <AppButton :class="styles.leadingAction" @click="openContentWindow">
          {{ activeProfile.type === "remote" ? t("View Content") : t("Edit Content") }}
        </AppButton>
        <AppButton @click="requestClose">
          {{ t("Cancel") }}
        </AppButton>
        <AppButton
          variant="primary"
          :disabled="busy || !changed || name.trim() === ''"
          @click="save"
        >
          {{ t("Save") }}
        </AppButton>
      </div>
    </template>
  </AppDialog>

  <AppDialog v-model="confirmingClose" :title="t('Unsaved Changes')">
    <p class="dialog-message">
      {{ t("You have unsaved changes. Do you want to discard them?") }}
    </p>
    <div class="row-actions dialog-actions">
      <AppButton @click="confirmingClose = false">
        {{ t("Cancel") }}
      </AppButton>
      <AppButton variant="danger" @click="forceClose">
        {{ t("Discard") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
