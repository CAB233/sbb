<script setup lang="ts">
import { MiuixTopAppBar } from "miuix-vue";

import { useDesktopHost } from "../app/desktop";
import { useToolbarSlots } from "./toolbarSlots";
import AppIcon from "./ui/AppIcon.vue";
import AppIconButton from "./ui/AppIconButton.vue";
import styles from "./PageHeader.module.css";

export interface PageHeaderBack {
  label: string;
  onClick: () => void;
}

const {
  title = "",
  subtitle,
  large = false,
  back,
} = defineProps<{
  title?: string;
  subtitle?: string;
  large?: boolean;
  back?: PageHeaderBack;
}>();

const host = useDesktopHost();
const { lead: leadSlot, end: endSlot } = useToolbarSlots();
</script>

<template>
  <template v-if="host !== null">
    <Teleport v-if="back && leadSlot" :to="leadSlot">
      <AppIconButton
        :aria-label="back.label"
        :title="back.label"
        @click="back.onClick()"
      >
        <AppIcon name="arrow_back" :size="18" />
      </AppIconButton>
    </Teleport>
    <Teleport v-if="$slots.actions && endSlot" :to="endSlot">
      <slot name="actions" />
    </Teleport>
  </template>

  <MiuixTopAppBar
    v-else
    class="miuix-top-bar"
    :class="styles.topBar"
    color="var(--surface-bar)"
    :title="$slots.title ? '' : title"
    :subtitle="subtitle"
    :large="large"
  >
    <template #navigation>
      <AppIconButton
        v-if="back"
        class="back-button"
        :aria-label="back.label"
        :title="back.label"
        @click="back.onClick()"
      >
        <AppIcon name="arrow_back" :size="20" />
      </AppIconButton>
      <slot v-else name="navigation" />
    </template>

    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>

    <template v-if="$slots.title || $slots.bottom" #bottom>
      <div v-if="$slots.title" :class="styles.richTitle">
        <h1 class="page-title"><slot name="title" /></h1>
      </div>
      <slot name="bottom" />
    </template>
  </MiuixTopAppBar>
</template>
