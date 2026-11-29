<script setup lang="ts">
import { computed } from "vue";

import type { DesktopHost, DesktopProfile } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppMenuItem } from "../../components/ui";
import { canShareFiles, shareError, shareFile } from "../../lib/sharing";

const props = defineProps<{
  host: DesktopHost;
  profile: DesktopProfile;
}>();

const emit = defineEmits<{
  showQr: [];
  showQrs: [];
}>();

const { t } = useI18n();

const fileSharingAvailable = computed(() => canShareFiles(props.host));

function exportProfileFile() {
  void props.host.profiles.exportData(props.profile.id).catch(showError);
}

function shareProfileFile() {
  props.host.profiles
    .encodeData(props.profile.id)
    .then((data) =>
      shareFile(props.host, `${props.profile.name}.bpf`, data, "application/octet-stream"),
    )
    .catch((error: unknown) => {
      const reportableError = shareError(error);
      if (reportableError !== null) {
        showError(reportableError);
      }
    });
}

function exportProfileContent() {
  void props.host.profiles.exportFile(props.profile.id).catch(showError);
}

function shareProfileContent() {
  props.host.profiles
    .readContent(props.profile.id)
    .then((content) =>
      shareFile(props.host, `${props.profile.name}.json`, content, "application/json"),
    )
    .catch((error: unknown) => {
      const reportableError = shareError(error);
      if (reportableError !== null) {
        showError(reportableError);
      }
    });
}
</script>

<template>
  <AppMenuItem icon="save" @select="exportProfileFile">
    {{ t("Save File") }}
  </AppMenuItem>
  <AppMenuItem v-if="fileSharingAvailable" icon="share" @select="shareProfileFile">
    {{ t("Share File") }}
  </AppMenuItem>
  <AppMenuItem icon="save" @select="exportProfileContent">
    {{ t("Save Content JSON") }}
  </AppMenuItem>
  <AppMenuItem v-if="fileSharingAvailable" icon="share" @select="shareProfileContent">
    {{ t("Share Content JSON File") }}
  </AppMenuItem>
  <AppMenuItem v-if="profile.type === 'remote'" icon="qr_code" @select="emit('showQr')">
    {{ t("Share URL as QR Code") }}
  </AppMenuItem>
  <AppMenuItem icon="qr_code" @select="emit('showQrs')">
    {{ t("Share as QRS Code") }}
  </AppMenuItem>
</template>
