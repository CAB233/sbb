<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import { MiuixInput, MiuixSwitch } from "miuix-vue";

import { formatRelativeTime } from "../../api/format";
import { useNow } from "../../app/context";
import type { DesktopHost, DesktopProfile } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, AppField, AppIcon } from "../../components/ui";
import styles from "../ProfileViews.module.css";

defineOptions({ inheritAttrs: false });

const { host, profile } = defineProps<{
  host: DesktopHost;
  profile: DesktopProfile | null;
}>();

const model = defineModel<boolean>({ default: true });

const emit = defineEmits<{
  close: [];
}>();

const { t, language } = useI18n();
const now = useNow(60_000);

const activeProfile = shallowRef<DesktopProfile | null>(profile);
const name = shallowRef(profile?.name ?? "");
const remoteUrl = shallowRef(profile?.remoteUrl ?? "");
const autoUpdate = shallowRef(profile?.autoUpdate ?? false);
const interval = shallowRef(String(profile?.autoUpdateIntervalMinutes ?? 60));
const confirmingClose = shallowRef(false);
const busy = shallowRef(false);

let unmounted = false;
onBeforeUnmount(() => {
  unmounted = true;
});

function resetForm(nextProfile: DesktopProfile) {
  activeProfile.value = nextProfile;
  name.value = nextProfile.name;
  remoteUrl.value = nextProfile.remoteUrl ?? "";
  autoUpdate.value = nextProfile.autoUpdate;
  interval.value = String(nextProfile.autoUpdateIntervalMinutes);
  confirmingClose.value = false;
  busy.value = false;
}

watch(
  () => [model.value, profile] as const,
  ([open, nextProfile], prev) => {
    const wasOpen = prev?.[0] ?? false;
    if (!open) {
      confirmingClose.value = false;
      return;
    }
    if (nextProfile === null) {
      return;
    }
    if (!wasOpen || activeProfile.value === null || activeProfile.value.id !== nextProfile.id) {
      resetForm(nextProfile);
    } else {
      activeProfile.value = nextProfile;
    }
  },
  { immediate: true },
);

const isOpen = computed(() => model.value && activeProfile.value !== null && profile !== null);

const changed = computed(() => {
  const current = activeProfile.value;
  if (current === null) {
    return false;
  }
  return (
    name.value.trim() !== current.name ||
    (current.type === "remote" &&
      (remoteUrl.value.trim() !== (current.remoteUrl ?? "") ||
        autoUpdate.value !== current.autoUpdate ||
        (Number(interval.value) || current.autoUpdateIntervalMinutes) !==
          current.autoUpdateIntervalMinutes))
  );
});

function forceClose() {
  confirmingClose.value = false;
  model.value = false;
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
  const current = activeProfile.value;
  if (current === null || busy.value || !changed.value || name.value.trim() === "") {
    return;
  }
  const currentHost = host;
  busy.value = true;
  currentHost.profiles
    .updateMetadata(current.id, {
      name: name.value.trim(),
      remoteUrl: current.type === "remote" ? remoteUrl.value.trim() : undefined,
      autoUpdate: autoUpdate.value,
      autoUpdateIntervalMinutes: Number(interval.value) || current.autoUpdateIntervalMinutes,
    })
    .then(() => {
      if (!unmounted) {
        forceClose();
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

function openContentWindow() {
  const current = activeProfile.value;
  if (current === null) {
    return;
  }
  host.profileEditor.openWindow(current.id, current.type === "remote");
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
