<script setup lang="ts">
import { computed, ref } from "vue";
import {
  MiuixArrowPreference,
  MiuixBasicComponent,
  MiuixCard,
  MiuixDropdownPreference,
  MiuixSmallTitle,
  MiuixSwitchPreference,
} from "miuix-vue";

import type { DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, AppField, AppSpinner, SecretInput } from "../../components/ui";
import styles from "../SettingsView.module.css";
import { openUpdateDialog, useUpdatesState } from "../UpdateViews";

const props = defineProps<{
  host: DesktopHost;
}>();

const { t } = useI18n();
const updates = useUpdatesState(() => props.host);

const noUpdatesVisible = ref(false);
const githubTokenVisible = ref(false);
const githubToken = ref("");
const githubTokenLoading = ref(false);
const githubTokenSaving = ref(false);
let tokenRequestId = 0;

const trackItems = computed(() => [t("Stable"), t("Beta")]);
const githubTokenBusy = computed(() => githubTokenLoading.value || githubTokenSaving.value);

function onSelectTrack(index: number) {
  const track = index === 1 ? "beta" : "stable";
  void props.host.updates.setTrack(track).catch(showError);
}

function onToggleAutoCheck(enabled: boolean) {
  void props.host.updates.setCheckUpdateEnabled(enabled).catch(showError);
}

function checkNow() {
  props.host.updates
    .check()
    .then((info) => {
      if (info !== null) {
        openUpdateDialog();
      } else {
        noUpdatesVisible.value = true;
      }
    })
    .catch(showError);
}

function editGitHubToken() {
  const requestId = ++tokenRequestId;
  githubToken.value = "";
  githubTokenVisible.value = true;
  githubTokenLoading.value = true;
  props.host.updates
    .getGitHubToken()
    .then((value) => {
      if (requestId === tokenRequestId && githubTokenVisible.value) {
        githubToken.value = value;
      }
    })
    .catch((error) => {
      if (requestId === tokenRequestId) {
        githubTokenVisible.value = false;
        showError(error);
      }
    })
    .finally(() => {
      if (requestId === tokenRequestId) {
        githubTokenLoading.value = false;
      }
    });
}

function closeGitHubTokenDialog() {
  if (!githubTokenBusy.value) {
    githubTokenVisible.value = false;
  }
}

function saveGitHubToken() {
  githubTokenSaving.value = true;
  props.host.updates
    .setGitHubToken(githubToken.value)
    .then(() => {
      githubTokenVisible.value = false;
    })
    .catch(showError)
    .finally(() => {
      githubTokenSaving.value = false;
    });
}
</script>

<template>
  <div v-if="updates !== null && updates.supported" class="miuix-section">
    <MiuixSmallTitle :text="t('Update')" />
    <MiuixCard :class="styles.groupCard">
      <MiuixDropdownPreference
        :title="t('Update Track')"
        :items="trackItems"
        :model-value="updates.track === 'beta' ? 1 : 0"
        @update:model-value="onSelectTrack"
      />

      <MiuixArrowPreference :title="t('GitHub Token')" @click="editGitHubToken" />

      <MiuixSwitchPreference
        :title="t('Automatic Update Check')"
        :model-value="updates.checkUpdateEnabled"
        @update:model-value="onToggleAutoCheck"
      />

      <MiuixBasicComponent
        :title="t('Check Update')"
        :disabled="updates.checking"
        clickable
        @click="checkNow"
      >
        <template v-if="updates.checking" #end>
          <AppSpinner :size="16" />
        </template>
      </MiuixBasicComponent>

      <MiuixArrowPreference
        v-if="updates.info !== null"
        :title="t('New version available: {version}', { version: updates.info.versionName })"
        @click="openUpdateDialog"
      />
    </MiuixCard>

    <AppDialog v-model="noUpdatesVisible" :title="t('Check Update')">
      <p class="dialog-message">{{ t("No updates available") }}</p>
      <div class="row-actions dialog-actions">
        <AppButton variant="primary" @click="noUpdatesVisible = false">
          {{ t("Ok") }}
        </AppButton>
      </div>
    </AppDialog>

    <AppDialog
      :model-value="githubTokenVisible"
      :title="t('GitHub Token')"
      :close-on-click-modal="!githubTokenBusy"
      :close-on-escape="!githubTokenBusy"
      @update:model-value="!$event && closeGitHubTokenDialog()"
    >
      <div v-if="githubTokenLoading" :class="styles.dialogLoading">
        <AppSpinner />
      </div>
      <AppField v-else v-slot="{ id }" :label="t('GitHub Token')">
        <SecretInput
          :id="id"
          v-model="githubToken"
          :placeholder="t('Get higher GitHub API rate limits')"
          :disabled="githubTokenSaving"
        />
      </AppField>
      <div class="row-actions dialog-actions">
        <AppButton :disabled="githubTokenBusy" @click="closeGitHubTokenDialog">
          {{ t("Cancel") }}
        </AppButton>
        <AppButton variant="primary" :disabled="githubTokenBusy" @click="saveGitHubToken">
          {{ t("Save") }}
        </AppButton>
      </div>
    </AppDialog>
  </div>
</template>
