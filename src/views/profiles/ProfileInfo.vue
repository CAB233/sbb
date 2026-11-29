<script setup lang="ts">
import { formatRelativeTime } from "../../api/format";
import { useNow } from "../../app/context";
import type { DesktopProfile } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppIcon } from "../../components/ui";
import styles from "../ProfileViews.module.css";

const { profile } = defineProps<{
  profile: DesktopProfile;
}>();

const { t, language } = useI18n();
const now = useNow(60_000);
</script>

<template>
  <span :class="styles.profileInfo">
    <span :class="styles.profileInfoItem">
      <AppIcon :name="profile.type === 'remote' ? 'language' : 'text_snippet'" :size="12" />
      {{ profile.type === "remote" ? t("Remote") : t("Local") }}
    </span>
    <span
      v-if="profile.type === 'remote' && profile.lastUpdated !== undefined"
      :class="styles.profileInfoItem"
    >
      <AppIcon name="schedule" :size="12" />
      {{ formatRelativeTime(profile.lastUpdated, now, language) }}
    </span>
  </span>
</template>
