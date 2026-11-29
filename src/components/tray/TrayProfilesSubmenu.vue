<script setup lang="ts">
import type { DesktopProfile } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppIcon } from "../ui";
import styles from "../../TrayMenu.module.css";

const { profiles, selectedId } = defineProps<{
  profiles: readonly DesktopProfile[];
  selectedId: string | null;
}>();

const emit = defineEmits<{
  select: [id: string];
  mouseenter: [];
  mouseleave: [];
}>();

const { t } = useI18n();
</script>

<template>
  <div
    :class="styles.submenu"
    data-tray-cascade-level="1"
    @mouseenter="emit('mouseenter')"
    @mouseleave="emit('mouseleave')"
  >
    <div
      v-if="profiles.length === 0"
      :class="styles.emptyRow"
    >
      {{ t("Empty profiles") }}
    </div>
    <div
      v-else
      :class="styles.submenuList"
    >
      <button
        v-for="profile in profiles"
        :key="profile.id"
        type="button"
        :class="styles.row"
        @click="emit('select', profile.id)"
      >
        <span :class="styles.rowIcon">
          <AppIcon
            v-if="profile.id === selectedId"
            name="check"
            :size="16"
          />
        </span>
        <span :class="styles.rowLabel">{{ profile.name }}</span>
      </button>
    </div>
  </div>
</template>
