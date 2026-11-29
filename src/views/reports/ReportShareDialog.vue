<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { MiuixSwitch } from "miuix-vue";

import type { DesktopCrashReportExportOptions, DesktopHost } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppButton, AppDialog, AppIcon } from "../../components/ui";
import { canShareFiles } from "../../lib/sharing";
import crashStyles from "../CrashReportsView.module.css";

const modelValue = defineModel<boolean>({ required: true });

const { host, hasConfiguration, hasLog } = defineProps<{
  host: DesktopHost;
  hasConfiguration: boolean;
  hasLog: boolean;
}>();

const emit = defineEmits<{
  save: [options: DesktopCrashReportExportOptions];
  share: [options: DesktopCrashReportExportOptions];
}>();

const { t } = useI18n();
const withConfiguration = shallowRef(false);
const withLog = shallowRef(true);
const encrypt = shallowRef(false);

const canShare = computed(() => canShareFiles(host));

watch(modelValue, (isOpen) => {
  if (isOpen) {
    withConfiguration.value = false;
    withLog.value = true;
    encrypt.value = false;
  }
});

const ageHintParts = computed(() => {
  const raw = t(
    "[age](https://github.com/filosottile/age) is a modern and secure asymmetric encryption tool. When enabled, the zip file is encrypted with this project's public key so it can be posted publicly, e.g. in GitHub issues.",
  );
  const match = /\[([^\]]+)\]\(([^)]+)\)/.exec(raw);
  if (match === null) {
    return { before: raw, label: "", href: "", after: "" };
  }
  return {
    before: raw.slice(0, match.index),
    label: match[1],
    href: match[2],
    after: raw.slice(match.index + match[0].length),
  };
});

function currentOptions(): DesktopCrashReportExportOptions {
  return {
    withConfiguration: withConfiguration.value,
    withLog: hasLog ? withLog.value : true,
    encrypt: encrypt.value,
  };
}

function close() {
  modelValue.value = false;
}

function save() {
  const options = currentOptions();
  close();
  emit("save", options);
}

function share() {
  const options = currentOptions();
  close();
  emit("share", options);
}
</script>

<template>
  <AppDialog v-model="modelValue" :title="t('Share')">
    <div v-if="hasConfiguration || hasLog" :class="crashStyles.shareSection">
      <label v-if="hasLog" class="toggle-line">
        <span>{{ t("With Log") }}</span>
        <MiuixSwitch v-model="withLog" />
      </label>
      <label v-if="hasConfiguration" class="toggle-line">
        <span>{{ t("With Configuration") }}</span>
        <MiuixSwitch v-model="withConfiguration" />
      </label>
      <div class="hint">
        {{
          hasLog
            ? t(
                "Logs and configuration files may contain private content and should not be made public.",
              )
            : t("Configuration files may contain private content and should not be made public.")
        }}
      </div>
    </div>

    <div :class="crashStyles.shareSection">
      <label class="toggle-line">
        <span>{{ t("Encrypt with age for Project S") }}</span>
        <MiuixSwitch v-model="encrypt" />
      </label>
      <div class="hint">
        {{ ageHintParts.before
        }}<a v-if="ageHintParts.href" :href="ageHintParts.href" target="_blank" rel="noreferrer">{{
          ageHintParts.label
        }}</a
        >{{ ageHintParts.after }}
      </div>
    </div>

    <div class="row-actions dialog-actions">
      <AppButton @click="close">{{ t("Cancel") }}</AppButton>
      <AppButton variant="primary" @click="save">
        <AppIcon name="save" :size="13" />
        {{ t("Save") }}
      </AppButton>
      <AppButton v-if="canShare" variant="primary" @click="share">
        <AppIcon name="share" :size="13" />
        {{ t("Share") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
