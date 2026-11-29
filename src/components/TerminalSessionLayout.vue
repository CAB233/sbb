<script setup lang="ts">
import { computed, useTemplateRef, watch, type StyleValue } from "vue";

import type { ModKey, Modifiers, TerminalKey } from "../lib/terminalKeys";
import styles from "../views/TerminalView.module.css";
import TerminalSymbolBar from "./TerminalSymbolBar.vue";
import AppSpinner from "./ui/AppSpinner.vue";

defineOptions({ inheritAttrs: false });

const BANNER_URL_REGEX = /https?:\/\/[^\s]+/g;

interface BannerSegment {
  type: "text" | "link";
  text: string;
}

function linkifyBanner(text: string): BannerSegment[] {
  const segments: BannerSegment[] = [];
  let plainTextStart = 0;
  for (const match of text.matchAll(BANNER_URL_REGEX)) {
    const offset = match.index;
    if (offset > plainTextStart) {
      segments.push({ type: "text", text: text.slice(plainTextStart, offset) });
    }
    const url = match[0];
    segments.push({ type: "link", text: url });
    plainTextStart = offset + url.length;
  }
  if (plainTextStart < text.length) {
    segments.push({ type: "text", text: text.slice(plainTextStart) });
  }
  return segments;
}

const {
  active,
  wrapStyle,
  connecting,
  banner,
  connectingLabel,
  barVisible,
  barFloating,
  keyboardInset,
  modifiers,
} = defineProps<{
  active: boolean;
  wrapStyle?: StyleValue;
  connecting: boolean;
  banner: string | null;
  connectingLabel: string;
  barVisible: boolean;
  barFloating: boolean;
  keyboardInset: number;
  modifiers: Modifiers;
}>();

const emit = defineEmits<{
  modifier: [mod: ModKey];
  key: [key: TerminalKey];
  paste: [];
  hostEl: [el: HTMLDivElement | null];
}>();

const hostRef = useTemplateRef<HTMLDivElement>("host");

watch(
  hostRef,
  (el) => {
    emit("hostEl", el);
  },
  { immediate: true },
);

const bannerSegments = computed(() =>
  banner ? linkifyBanner(banner) : [],
);

defineExpose({ hostRef });
</script>

<template>
  <div
    :class="styles.terminalHostWrap"
    :style="[wrapStyle, !active && { display: 'none' }]"
  >
    <div ref="host" :class="styles.terminalHost" />
    <div
      v-if="active && (connecting || banner)"
      :class="styles.terminalConnecting"
    >
      <AppSpinner
        v-if="connecting"
        :size="28"
        :stroke-width="3"
        :class="styles.terminalConnectingSpinner"
      />
      <div v-if="banner" class="card" :class="styles.terminalBanner">
        <template v-for="(segment, index) in bannerSegments" :key="`${segment.type}:${index}`">
          <a
            v-if="segment.type === 'link'"
            :href="segment.text"
            target="_blank"
            rel="noreferrer"
          >
            {{ segment.text }}
          </a>
          <template v-else>{{ segment.text }}</template>
        </template>
      </div>
      <span v-else :class="styles.terminalConnectingLabel">
        {{ connectingLabel }}
      </span>
    </div>
  </div>
  <TerminalSymbolBar
    v-if="barVisible"
    :modifiers="modifiers"
    :floating="barFloating"
    :keyboard-inset="keyboardInset"
    @modifier="emit('modifier', $event)"
    @key="emit('key', $event)"
    @paste="emit('paste')"
  />
</template>
