<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  MiuixArrowPreference,
  MiuixCard,
  MiuixSmallTitle,
  MiuixSwitchPreference,
} from "miuix-vue";

import { navigate } from "../../app/context";
import { useI18n } from "../../app/i18n";
import {
  DEFAULT_DARK_THEME_NAME,
  DEFAULT_LIGHT_THEME_NAME,
  type TerminalConfig,
} from "../../lib/tailscaleSSH";
import { parseCustomTheme, type Scheme } from "../../lib/terminalTheme";
import styles from "../SettingsView.module.css";

const props = defineProps<{
  scheme: Scheme;
  name: string;
  custom: string;
}>();

const emit = defineEmits<{
  change: [patch: Partial<TerminalConfig>];
}>();

const { t } = useI18n();
const isDark = computed(() => props.scheme === "dark");
const isCustom = computed(() => props.name === "");
const remembered = ref(
  props.name || (isDark.value ? DEFAULT_DARK_THEME_NAME : DEFAULT_LIGHT_THEME_NAME),
);

watch(
  () => [props.scheme, props.name] as const,
  ([scheme, name]) => {
    if (name !== "") {
      remembered.value = name;
    } else if (!remembered.value) {
      remembered.value =
        scheme === "dark" ? DEFAULT_DARK_THEME_NAME : DEFAULT_LIGHT_THEME_NAME;
    }
  },
);

const invalid = computed(
  () => isCustom.value && props.custom.trim() !== "" && parseCustomTheme(props.custom) === null,
);

function setName(value: string) {
  if (value !== "") {
    remembered.value = value;
  }
  emit("change", isDark.value ? { darkThemeName: value } : { lightThemeName: value });
}

function toggleCustom(enabled: boolean) {
  setName(enabled ? "" : remembered.value);
}
</script>

<template>
  <div class="miuix-section">
    <MiuixSmallTitle :text="isDark ? t('Dark') : t('Light')" />
    <MiuixCard :class="styles.groupCard">
      <MiuixArrowPreference
        :title="t('Theme')"
        :disabled="isCustom"
        @click="navigate(`settings/preferences/terminal/theme/${scheme}`)"
      >
        <template #end>
          <span :class="styles.rowDetail">
            {{ isCustom ? t("Custom theme") : name }}
          </span>
        </template>
      </MiuixArrowPreference>

      <MiuixSwitchPreference
        :title="t('Custom theme')"
        :model-value="isCustom"
        @update:model-value="toggleCustom"
      />

      <MiuixArrowPreference
        v-if="isCustom"
        :title="t('Edit custom theme')"
        @click="navigate(`settings/preferences/terminal/custom/${scheme}`)"
      >
        <template v-if="invalid" #end>
          <span :class="styles.fieldError">{{ t("Invalid theme JSON") }}</span>
        </template>
      </MiuixArrowPreference>
    </MiuixCard>
  </div>
</template>
