<script setup lang="ts" generic="T extends string | number">
import { computed, shallowRef, useTemplateRef } from "vue";

import AppIcon from "./AppIcon.vue";
import { useOutsideAndEscapeDismiss, usePopoverPosition } from "./popover";

export interface SelectOption<V extends string | number = string | number> {
  value: V;
  label: string;
}

const {
  id,
  options,
  disabled = false,
  inline = false,
  placeholder,
  ariaLabel,
} = defineProps<{
  id?: string;
  options: SelectOption<T>[];
  disabled?: boolean;
  inline?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}>();

const model = defineModel<T>({ required: true });

const emit = defineEmits<{
  change: [value: T];
}>();

defineSlots<{
  selected?: (props: { option: SelectOption<T> }) => unknown;
  option?: (props: { option: SelectOption<T>; selected: boolean }) => unknown;
}>();

const open = shallowRef(false);
const anchorRef = useTemplateRef<HTMLDivElement>("anchor");
const listRef = useTemplateRef<HTMLDivElement>("list");

const selected = computed(() =>
  options.find((option) => option.value === model.value),
);

function close() {
  open.value = false;
}

useOutsideAndEscapeDismiss(() => [anchorRef.value, listRef.value], open, close);
usePopoverPosition(anchorRef, listRef, open, close, {
  width: () => (inline ? "min-anchor" : "anchor"),
});

function toggle() {
  if (disabled) {
    return;
  }
  open.value = !open.value;
}

function selectOption(value: T) {
  close();
  if (value !== model.value) {
    model.value = value;
    emit("change", value);
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (!open.value || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) {
    return;
  }
  event.preventDefault();
  const items = Array.from(
    listRef.value?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [],
  );
  if (items.length === 0) {
    return;
  }
  const current = items.indexOf(document.activeElement as HTMLButtonElement);
  const next =
    current === -1
      ? event.key === "ArrowDown"
        ? 0
        : items.length - 1
      : current + (event.key === "ArrowDown" ? 1 : -1);
  items[(next + items.length) % items.length]?.focus();
}
</script>

<template>
  <div
    ref="anchor"
    class="menu-anchor select-anchor"
    :class="{ inline }"
    @keydown="onKeyDown"
  >
    <button
      :id="id"
      type="button"
      class="select"
      :class="{ inline }"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-label="ariaLabel"
      :disabled="disabled"
      @click="toggle"
    >
      <span class="select-value" :class="{ 'select-placeholder': !selected }">
        <slot v-if="selected" name="selected" :option="selected">
          {{ selected.label }}
        </slot>
        <template v-else>{{ placeholder }}</template>
      </span>
      <AppIcon name="unfold_more" :size="13" class="select-chevron" />
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="list"
        class="menu popover-menu select-menu"
        :class="{ grow: inline }"
        role="listbox"
        @keydown="onKeyDown"
      >
        <button
          v-for="option in options"
          :key="String(option.value)"
          type="button"
          role="option"
          :aria-selected="option.value === model"
          class="menu-item"
          :class="{ selected: option.value === model }"
          @click="selectOption(option.value)"
        >
          <span class="menu-check">
            <AppIcon v-if="option.value === model" name="check" :size="13" />
          </span>
          <slot name="option" :option="option" :selected="option.value === model">
            {{ option.label }}
          </slot>
        </button>
      </div>
    </Teleport>
  </div>
</template>
