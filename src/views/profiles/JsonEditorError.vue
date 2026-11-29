<script setup lang="ts">
import { useI18n } from "../../app/i18n";
import { AppButton } from "../../components/ui";
import styles from "../ProfileViews.module.css";

defineOptions({ inheritAttrs: false });

const { error = null, retry } = defineProps<{
  error?: Error | null;
  retry?: () => void;
}>();

const { t } = useI18n();
</script>

<template>
  <div :class="['banner error', styles.editorBanner]">
    <span :class="styles.editorBannerMessage">
      {{ error?.message || t("Unavailable") }}
    </span>
    <AppButton v-if="retry" @click="retry">
      {{ t("Retry") }}
    </AppButton>
  </div>
</template>
