<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";

import { useIsMobile } from "../../app/context";
import {
  useDesktopProfiles,
  type DesktopHost,
  type DesktopProfile,
} from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import {
  AppBottomSheet,
  AppButton,
  AppDialog,
  AppIcon,
  AppIconButton,
} from "../../components/ui";
import ProfileQRSDialog from "../ProfileQRSDialog.vue";
import EditProfileDialog from "./EditProfileDialog.vue";
import ProfilePickerList from "./ProfilePickerList.vue";
import ProfileQRDialog from "./ProfileQRDialog.vue";
import styles from "../ProfileViews.module.css";

const props = withDefaults(
  defineProps<{
    host: DesktopHost;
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
const isMobile = useIsMobile();
const profilesState = useDesktopProfiles(() => props.host);

const profiles = computed(() => profilesState.value.profiles);
const selectedId = computed(() => profilesState.value.selectedId);

const editing = ref(false);
const updatingId = ref<string | null>(null);

const editingProfile = shallowRef<DesktopProfile | null>(null);
const editingProfileOpen = ref(false);

const qrProfile = shallowRef<DesktopProfile | null>(null);
const qrOpen = ref(false);

const qrsProfile = shallowRef<DesktopProfile | null>(null);
const qrsOpen = ref(false);

const subDialogOpen = computed(
  () => editingProfileOpen.value || qrOpen.value || qrsOpen.value,
);

const desktopDialogOpen = computed(
  () => !isMobile.value && props.modelValue && !subDialogOpen.value,
);
const mobileSheetOpen = computed(
  () => isMobile.value && props.modelValue && !subDialogOpen.value,
);

watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      editing.value = false;
      editingProfileOpen.value = false;
      qrOpen.value = false;
      qrsOpen.value = false;
    }
  },
);

watch(
  () => profiles.value.length,
  (length) => {
    if (length === 0) {
      editing.value = false;
    }
  },
);

function closePicker() {
  emit("update:modelValue", false);
  emit("close");
}

function onHostModelUpdate(next: boolean) {
  if (!next) {
    closePicker();
  }
}

function selectProfile(id: string) {
  props.host.profiles.select(id).then(closePicker).catch(showError);
}

function updateRemote(profile: DesktopProfile) {
  updatingId.value = profile.id;
  props.host.profiles
    .updateRemote(profile.id)
    .catch(showError)
    .finally(() => {
      if (updatingId.value === profile.id) {
        updatingId.value = null;
      }
    });
}

function removeProfile(id: string) {
  void props.host.profiles.remove(id).catch(showError);
}

function reorderProfiles(ids: string[]) {
  void props.host.profiles.reorder(ids).catch(showError);
}

function openEdit(profile: DesktopProfile) {
  editingProfile.value = profile;
  editingProfileOpen.value = true;
}

function openQr(profile: DesktopProfile) {
  qrProfile.value = profile;
  qrOpen.value = true;
}

function openQrs(profile: DesktopProfile) {
  qrsProfile.value = profile;
  qrsOpen.value = true;
}
</script>

<template>
  <AppDialog
    :model-value="desktopDialogOpen"
    :content-class="styles.profilePickerDialog"
    @update:model-value="onHostModelUpdate"
  >
    <div :class="styles.profilePickerHeader">
      <h3 :class="styles.profilePickerTitle">{{ t("Profiles") }}</h3>
      <AppIconButton
        v-if="profiles.length > 0"
        :title="editing ? t('Done') : t('Edit')"
        :active="editing"
        @click="editing = !editing"
      >
        <AppIcon :name="editing ? 'check' : 'edit'" :size="16" />
      </AppIconButton>
    </div>

    <ProfilePickerList
      :host="host"
      :profiles="profiles"
      :selected-id="selectedId"
      :editing="editing"
      :updating-id="updatingId"
      @select="selectProfile"
      @edit="openEdit"
      @update-remote="updateRemote"
      @show-qr="openQr"
      @show-qrs="openQrs"
      @remove="removeProfile"
      @reorder="reorderProfiles"
    />

    <div class="row-actions dialog-actions">
      <AppButton variant="primary" @click="closePicker">
        {{ t("Done") }}
      </AppButton>
    </div>
  </AppDialog>

  <AppBottomSheet
    :model-value="mobileSheetOpen"
    :title="t('Profiles')"
    @update:model-value="onHostModelUpdate"
  >
    <template v-if="profiles.length > 0" #end-action>
      <AppIconButton
        :title="editing ? t('Done') : t('Edit')"
        :active="editing"
        @click="editing = !editing"
      >
        <AppIcon :name="editing ? 'check' : 'edit'" :size="16" />
      </AppIconButton>
    </template>

    <ProfilePickerList
      :host="host"
      :profiles="profiles"
      :selected-id="selectedId"
      :editing="editing"
      :updating-id="updatingId"
      @select="selectProfile"
      @edit="openEdit"
      @update-remote="updateRemote"
      @show-qr="openQr"
      @show-qrs="openQrs"
      @remove="removeProfile"
      @reorder="reorderProfiles"
    />

    <div :class="['row-actions dialog-actions', styles.sheetFooter]">
      <AppButton variant="primary" @click="closePicker">
        {{ t("Done") }}
      </AppButton>
    </div>
  </AppBottomSheet>

  <EditProfileDialog
    v-model="editingProfileOpen"
    :host="host"
    :profile="editingProfile"
  />
  <ProfileQRDialog v-model="qrOpen" :profile="qrProfile" />
  <ProfileQRSDialog v-model="qrsOpen" :host="host" :profile="qrsProfile" />
</template>
