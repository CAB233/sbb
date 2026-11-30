<script setup lang="ts">
import { computed } from "vue";
import { MiuixNavigationBar, type MiuixNavigationItem } from "miuix-vue";

import { navigate } from "../../app/context";
import type { NavDestination } from "../../app/router";
import styles from "../../App.module.css";
import { AppIcon } from "../ui";
import { TaildropNavBadge } from "../../views/TaildropView";

const { destinations } = defineProps<{
  destinations: NavDestination[];
}>();

const activeIndex = computed(() => {
  const index = destinations.findIndex((item) => item.active);
  return index >= 0 ? index : 0;
});

const navBarItems = computed<MiuixNavigationItem[]>(() =>
  destinations.map((item) => ({ label: item.label })),
);

function selectIndex(index: number) {
  const destination = destinations[index];
  if (destination) {
    navigate(destination.page);
  }
}
</script>

<template>
  <div :class="styles.mobileBottomNav">
    <MiuixNavigationBar
      :model-value="activeIndex"
      :items="navBarItems"
      :show-divider="false"
      @update:model-value="selectIndex"
    >
      <template #icon="{ index }">
        <span :class="styles.mobileNavIcon">
          <AppIcon
            v-if="destinations[index]"
            :icon="destinations[index].icon"
            :size="22"
            :weight="destinations[index].active ? 'medium' : 'regular'"
          />
          <span
            v-if="destinations[index]?.showTaildropBadge"
            :class="styles.mobileNavBadge"
          >
            <TaildropNavBadge />
          </span>
        </span>
      </template>
    </MiuixNavigationBar>
  </div>
</template>
