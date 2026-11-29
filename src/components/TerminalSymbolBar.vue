<script lang="ts">
export const SYMBOL_BAR_HEIGHT = 46;
</script>

<script setup lang="ts">
import { useI18n, type MessageKey } from "../app/i18n";
import {
  DEFAULT_KEYS,
  type ModKey,
  type Modifiers,
  type SpecialKeyId,
  type TerminalKey,
} from "../lib/terminalKeys";
import AppIcon from "./ui/AppIcon.vue";
import styles from "./TerminalSymbolBar.module.css";

const SPECIAL_ARIA: Record<SpecialKeyId, MessageKey> = {
  esc: "Escape",
  tab: "Tab",
  up: "Arrow up",
  down: "Arrow down",
  left: "Arrow left",
  right: "Arrow right",
};

defineProps<{
  modifiers: Modifiers;
  floating: boolean;
  keyboardInset: number;
}>();

const emit = defineEmits<{
  modifier: [mod: ModKey];
  key: [key: TerminalKey];
  paste: [];
}>();

const { t } = useI18n();
</script>

<template>
  <div
    :class="[styles.terminalSymbolBar, floating && styles.floating]"
    :style="floating ? { bottom: `${keyboardInset}px` } : undefined"
    role="toolbar"
    :aria-label="t('Terminal keys')"
  >
    <template v-for="item in DEFAULT_KEYS" :key="item.key">
      <span
        v-if="item.kind === 'divider'"
        :class="styles.symbolDivider"
        aria-hidden="true"
      />
      <button
        v-else-if="item.kind === 'modifier'"
        type="button"
        :class="modifiers[item.mod] === 'off' ? undefined : styles[modifiers[item.mod]]"
        :aria-label="item.mod === 'ctrl' ? t('Control') : t('Option')"
        :aria-pressed="modifiers[item.mod] !== 'off'"
        @pointerdown.prevent
        @click="emit('modifier', item.mod)"
      >
        {{ item.label }}
      </button>
      <button
        v-else-if="item.kind === 'paste'"
        type="button"
        :aria-label="t('Paste')"
        @pointerdown.prevent
        @click="emit('paste')"
      >
        <AppIcon name="content_copy" :size="16" />
      </button>
      <button
        v-else-if="item.kind === 'text'"
        type="button"
        :class="styles.symbol"
        :aria-label="item.char"
        @pointerdown.prevent
        @click="emit('key', item)"
      >
        {{ item.char }}
      </button>
      <button
        v-else
        type="button"
        :aria-label="t(SPECIAL_ARIA[item.id])"
        @pointerdown.prevent
        @click="emit('key', item)"
      >
        {{ item.label }}
      </button>
    </template>
  </div>
</template>
