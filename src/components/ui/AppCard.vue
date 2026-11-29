<script setup lang="ts">
import { MiuixCard, type MiuixCardPressFeedback } from "miuix-vue";

import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";
import styles from "./AppCard.module.css";

withDefaults(
  defineProps<{
    icon?: IconName;
    title?: string;
    wide?: boolean;
    noPadding?: boolean;
    overflowVisible?: boolean;
    pressFeedback?: MiuixCardPressFeedback;
    showIndication?: boolean;
    holdDown?: boolean;
  }>(),
  {
    wide: false,
    noPadding: false,
    overflowVisible: false,
    pressFeedback: "none",
    showIndication: false,
    holdDown: false,
  },
);

const emit = defineEmits<{
  click: [event: MouseEvent];
  longPress: [];
}>();
</script>

<template>
  <MiuixCard
    :class="[
      styles.appCard,
      wide && 'wide',
      noPadding && styles.noPadding,
      overflowVisible && styles.overflowVisible,
    ]"
    :press-feedback="pressFeedback"
    :show-indication="showIndication"
    :hold-down="holdDown"
    @click="emit('click', $event)"
    @long-press="emit('longPress')"
  >
    <div v-if="title || $slots.title || $slots.actions" class="card-header">
      <AppIcon v-if="icon" :name="icon" />
      <span>
        <slot name="title">{{ title }}</slot>
      </span>
      <div v-if="$slots.actions" class="actions">
        <slot name="actions" />
      </div>
    </div>
    <slot />
  </MiuixCard>
</template>
