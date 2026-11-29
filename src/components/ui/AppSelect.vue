<script setup lang="ts" generic="T extends string | number">
import { computed, ref } from "vue";

import AppIcon from "./AppIcon.vue";
import { useOutsideAndEscapeDismiss, usePopoverPosition } from "./popover";

export interface SelectOption<V extends string | number = string | number> {
  value: V;
  label: string;
}

const props = withDefaults(
  defineProps<{
    id?: string;
    options: SelectOption<T>[];
    modelValue: T;
    disabled?: boolean;
    inline?: boolean;
    placeholder?: string;
    ariaLabel?: string;
  }>(),
  {
    disabled: false,
    inline: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: T];
  change: [value: T];
}>();

const open = ref(false);
const anchorRef = ref<HTMLDivElement | null>(null);
const listRef = ref<HTMLDivElement | null>(null);

const selected = computed(() =>
  props.options.find((option) => option.value === props.modelValue),
);

function close() {
  open.value = false;
}

useOutsideAndEscapeDismiss(() => [anchorRef.value, listRef.value], open, close);
usePopoverPosition(anchorRef, listRef, open, close, {
  width: props.inline ? "min-anchor" : "anchor",
});

function toggle() {
  if (props.disabled) {
    return;
  }
  open.value = !open.value;
}

function selectOption(value: T) {
  close();
  if (value !== props.modelValue) {
    emit("update:modelValue", value);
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
    ref="anchorRef"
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
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="listRef"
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
          :aria-selected="option.value === modelValue"
          class="menu-item"
          :class="{ selected: option.value === modelValue }"
          @click="selectOption(option.value)"
        >
          <span class="menu-check">
            <AppIcon v-if="option.value === modelValue" name="check" :size="13" />
          </span>
          <slot name="option" :option="option" :selected="option.value === modelValue">
            {{ option.label }}
          </slot>
        </button>
      </div>
    </Teleport>
  </div>
</template>
