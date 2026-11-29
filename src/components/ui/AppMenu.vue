<script setup lang="ts">
import { computed, ref } from "vue";

import { useI18n } from "../../app/i18n";
import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";
import AppIconButton from "./AppIconButton.vue";
import { useOutsideAndEscapeDismiss, usePopoverPosition } from "./popover";
import { provideMenuClose, provideSubMenuGroup } from "./subMenuGroup";

const props = withDefaults(
  defineProps<{
    icon?: IconName;
    title?: string;
    align?: "end" | "start";
    disabled?: boolean;
  }>(),
  {
    icon: "more_vert",
    align: "end",
    disabled: false,
  },
);

const { t } = useI18n();
const open = ref(false);
const anchorRef = ref<HTMLDivElement | null>(null);
const menuRef = ref<HTMLDivElement | null>(null);

const subMenuGroup = provideSubMenuGroup();

function close() {
  open.value = false;
  subMenuGroup.setOpenId(null);
}

function toggle() {
  if (props.disabled) {
    return;
  }
  if (open.value) {
    close();
  } else {
    open.value = true;
  }
}

provideMenuClose(close);

const triggerTitle = computed(() => props.title ?? t("Others"));

useOutsideAndEscapeDismiss(() => [anchorRef.value, menuRef.value], open, close);
usePopoverPosition(anchorRef, menuRef, open, close, {
  alignEnd: props.align === "end",
});

function onMenuKeyUp(event: KeyboardEvent) {
  if (event.key === "Enter" || event.key === " ") {
    close();
  }
}
</script>

<template>
  <div ref="anchorRef" class="menu-anchor">
    <slot name="trigger" :open="open" :toggle="toggle">
      <AppIconButton
        :active="open"
        :title="triggerTitle"
        :aria-label="triggerTitle"
        :aria-expanded="open"
        :disabled="disabled"
        @click="toggle"
      >
        <AppIcon :name="icon" />
      </AppIconButton>
    </slot>

    <Teleport to="body">
      <div
        v-if="open"
        ref="menuRef"
        class="menu popover-menu"
        role="menu"
        @keyup="onMenuKeyUp"
      >
        <slot :close="close" />
      </div>
    </Teleport>
  </div>
</template>
