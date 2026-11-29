<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";

import { useDesktopProfiles, type DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppCard, AppIcon, AppIconButton, AppMenu, AppMenuItem } from "../../components/ui";
import ProfileQRSDialog from "../ProfileQRSDialog.vue";
import CreateProfileDialog from "./CreateProfileDialog.vue";
import EditProfileDialog from "./EditProfileDialog.vue";
import ProfileImportDialog, { type ProfileImportRequest } from "./ProfileImportDialog.vue";
import ProfileInfo from "./ProfileInfo.vue";
import ProfilePickerDialog from "./ProfilePickerDialog.vue";
import ProfileQRDialog from "./ProfileQRDialog.vue";
import ShareMenuItems from "./ShareMenuItems.vue";
import styles from "../ProfileViews.module.css";

const props = defineProps<{
  host: DesktopHost;
}>();

const { t } = useI18n();
const profilesState = useDesktopProfiles(() => props.host);

const profiles = computed(() => profilesState.value.profiles);
const selected = computed(
  () => profiles.value.find((profile) => profile.id === profilesState.value.selectedId) ?? null,
);

const picking = ref(false);
const creating = ref(false);
const editing = ref(false);
const showingQR = ref(false);
const showingQRS = ref(false);
const updating = ref(false);
const importRequest = shallowRef<ProfileImportRequest | null>(null);
const importing = ref(false);

function importFromFile() {
  props.host.profiles
    .pickImportFile()
    .then((request) => {
      if (request !== null) {
        importRequest.value = request;
        importing.value = true;
      }
    })
    .catch(showError);
}

function updateRemote() {
  const current = selected.value;
  if (current === null) {
    return;
  }
  updating.value = true;
  props.host.profiles
    .updateRemote(current.id)
    .catch(showError)
    .finally(() => {
      updating.value = false;
    });
}
</script>

<template>
  <AppCard icon="folder" :title="t('Profile')" wide>
    <template #actions>
      <AppMenu icon="add">
        <AppMenuItem icon="download" @select="importFromFile">
          {{ t("Import from File") }}
        </AppMenuItem>
        <AppMenuItem icon="edit" @select="creating = true">
          {{ t("Create Manually") }}
        </AppMenuItem>
      </AppMenu>
    </template>

    <p v-if="profiles.length === 0" :class="styles.profileEmpty">
      {{ t("Empty profiles") }}
    </p>
    <template v-else>
      <button type="button" :class="styles.profileSelector" @click="picking = true">
        <span :class="styles.profileSelectorName">
          {{ selected?.name ?? t("Select Profile") }}
        </span>
        <AppIcon name="unfold_more" :size="16" />
      </button>

      <template v-if="selected !== null">
        <div :class="styles.profileMeta">
          <ProfileInfo :profile="selected" />
        </div>
        <div :class="['row-actions', styles.profileActions]">
          <AppIconButton :title="t('Edit')" @click="editing = true">
            <AppIcon name="edit" :size="16" />
          </AppIconButton>
          <AppIconButton
            v-if="selected.type === 'remote'"
            :title="t('Update')"
            :disabled="updating"
            @click="updateRemote"
          >
            <span :class="updating && styles.spin">
              <AppIcon name="sync" :size="16" />
            </span>
          </AppIconButton>
          <AppMenu icon="share">
            <ShareMenuItems
              :host="host"
              :profile="selected"
              @show-qr="showingQR = true"
              @show-qrs="showingQRS = true"
            />
          </AppMenu>
        </div>
      </template>
    </template>

    <ProfilePickerDialog v-model="picking" :host="host" />
    <CreateProfileDialog v-model="creating" :host="host" />
    <ProfileImportDialog v-model="importing" :host="host" :request="importRequest" />
    <EditProfileDialog v-model="editing" :host="host" :profile="selected" />
    <ProfileQRDialog v-model="showingQR" :profile="selected" />
    <ProfileQRSDialog v-model="showingQRS" :host="host" :profile="selected" />
  </AppCard>
</template>
