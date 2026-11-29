<script setup lang="ts">
import { computed } from "vue";

import type { DesktopHost, DesktopProfile } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import { AppMenuItem } from "../../components/ui";
import { canShareFiles, shareError, shareFile } from "../../lib/sharing";

defineOptions({ inheritAttrs: false });

const { host, profile } = defineProps<{
  host: DesktopHost;
  profile: DesktopProfile;
}>();

const emit = defineEmits<{
  showQr: [];
  showQrs: [];
}>();

const { t } = useI18n();

const fileSharingAvailable = computed(() => canShareFiles(host));

function exportProfileFile() {
  void host.profiles.exportData(profile.id).catch(showError);
}

function shareProfileFile() {
  host.profiles
    .encodeData(profile.id)
    .then((data) =>
      shareFile(host, `${profile.name}.bpf`, data, "application/octet-stream"),
    )
    .catch((error: unknown) => {
      const reportableError = shareError(error);
      if (reportableError !== null) {
        showError(reportableError);
      }
    });
}

function exportProfileContent() {
  void host.profiles.exportFile(profile.id).catch(showError);
}

function shareProfileContent() {
  host.profiles
    .readContent(profile.id)
    .then((content) =>
      shareFile(host, `${profile.name}.json`, content, "application/json"),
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
