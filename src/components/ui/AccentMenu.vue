<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from "vue";
import { MiuixColorPicker } from "miuix-vue";

import {
  ACCENT_PRESETS,
  isAccentPreset,
  normalizeAccentColor,
  type AccentPreference,
  type AccentPreset,
} from "../../app/context";
import { useI18n, type MessageKey } from "../../app/i18n";
import AppButton from "./AppButton.vue";
import AppDialog from "./AppDialog.vue";
import AppIcon from "./AppIcon.vue";
import { useOutsideAndEscapeDismiss, usePopoverPosition } from "./popover";
import styles from "./AccentMenu.module.css";

const ACCENT_TITLES: Record<AccentPreset, MessageKey> = {
  default: "Default",
  blue: "Blue",
  purple: "Purple",
  pink: "Pink",
  red: "Red",
  orange: "Orange",
  yellow: "Yellow",
  green: "Green",
  graphite: "Graphite",
};

function cssColorToHex(color: string): string | null {
  const direct = normalizeAccentColor(color);
  if (direct !== null) {
    return direct;
  }
  const match = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/i.exec(
    color.trim(),
  );
  if (!match) {
    return null;
  }
  const toByte = (raw: string) =>
    Math.max(0, Math.min(255, Math.round(Number(raw))))
      .toString(16)
      .padStart(2, "0");
  return `#${toByte(match[1])}${toByte(match[2])}${toByte(match[3])}`;
}

// `openUp` is kept for API compatibility: the popup is teleported to <body> and
// usePopoverPosition flips it above the anchor automatically when it does not fit.
defineProps<{
  openUp?: boolean;
}>();

const model = defineModel<AccentPreference>({ required: true });

const emit = defineEmits<{
  change: [accent: AccentPreference];
}>();

const { t } = useI18n();
const open = shallowRef(false);
const customDialogOpen = shallowRef(false);
const draftColor = shallowRef("#3482ff");
const anchorRef = useTemplateRef<HTMLDivElement>("anchor");
const menuRef = useTemplateRef<HTMLDivElement>("menu");

function closeMenu() {
  open.value = false;
}

useOutsideAndEscapeDismiss(() => [anchorRef.value, menuRef.value], open, closeMenu);
usePopoverPosition(anchorRef, menuRef, open, closeMenu, { alignEnd: true });

const customValue = computed(() =>
  isAccentPreset(model.value) ? null : model.value,
);

const draftHex = computed(() => cssColorToHex(draftColor.value) ?? "#3482ff");

function emitAccent(accent: AccentPreference) {
  model.value = accent;
  emit("change", accent);
}

function selectPreset(preset: AccentPreset) {
  emitAccent(preset);
  open.value = false;
}

function openCustomPicker() {
  open.value = false;
  const current =
    customValue.value ??
    cssColorToHex(
      getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
    ) ??
    "#3482ff";
  draftColor.value = current;
  customDialogOpen.value = true;
}

function saveCustomColor() {
  const normalized = cssColorToHex(draftColor.value);
  if (normalized !== null) {
    emitAccent(normalized);
  }
  customDialogOpen.value = false;
}
</script>

<template>
  <div ref="anchor" class="menu-anchor">
    <AppButton
      class="button"
      :class="styles.trigger"
      :aria-expanded="open"
      @click="open = !open"
    >
      <template v-if="isAccentPreset(model)">
        <span class="accent-dot" :data-accent="model" />
        {{ t(ACCENT_TITLES[model]) }}
      </template>
      <template v-else>
        <span class="accent-dot" :style="{ background: model }" />
        {{ model.toUpperCase() }}
      </template>
      <AppIcon :class="styles.triggerIcon" name="unfold_more" :size="13" />
    </AppButton>

    <Teleport to="body">
      <div
        v-if="open"
        ref="menu"
        class="menu popover-menu accent-menu"
        :class="styles.accentPopover"
        role="group"
        :aria-label="t('Theme')"
      >
        <div class="accent-picker">
          <button
            v-for="preset in ACCENT_PRESETS"
            :key="preset"
            type="button"
            :title="t(ACCENT_TITLES[preset])"
            :aria-label="t(ACCENT_TITLES[preset])"
            :aria-pressed="model === preset"
            :class="{ active: model === preset }"
            :data-accent="preset"
            @click="selectPreset(preset)"
          />
          <button
            type="button"
            class="custom"
            :class="{ active: customValue !== null }"
            :title="t('Custom color')"
            :aria-label="t('Custom color')"
            :aria-pressed="customValue !== null"
            @click="openCustomPicker"
          />
        </div>
      </div>
    </Teleport>

    <AppDialog
      v-model="customDialogOpen"
      :title="t('Custom color')"
    >
      <MiuixColorPicker v-model="draftColor" show-preview />
      <div :class="styles.pickerPreviewRow">
        <span :class="styles.pickerSwatch" :style="{ background: draftHex }" />
        <span :class="styles.pickerHex">{{ draftHex.toUpperCase() }}</span>
      </div>
      <div class="dialog-actions-equal">
        <AppButton @click="customDialogOpen = false">{{ t("Cancel") }}</AppButton>
        <AppButton variant="primary" @click="saveCustomColor">{{ t("Save") }}</AppButton>
      </div>
    </AppDialog>
  </div>
</template>
