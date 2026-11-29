<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from "vue";

import { useI18n } from "../../app/i18n";
import type { IconName } from "../iconPaths";
import AppIcon from "./AppIcon.vue";
import AppIconButton from "./AppIconButton.vue";
import { useOutsideAndEscapeDismiss, usePopoverPosition } from "./popover";
import { provideMenuClose, provideSubMenuGroup } from "./subMenuGroup";

const {
  icon = "more_vert",
  title,
  align = "end",
  disabled = false,
} = defineProps<{
  icon?: IconName;
  title?: string;
  align?: "end" | "start";
  disabled?: boolean;
}>();

defineSlots<{
  trigger?: (props: { open: boolean; toggle: () => void }) => unknown;
  default?: (props: { close: () => void }) => unknown;
}>();

const { t } = useI18n();
const open = shallowRef(false);
const anchorRef = useTemplateRef<HTMLDivElement>("anchor");
const menuRef = useTemplateRef<HTMLDivElement>("menu");

const subMenuGroup = provideSubMenuGroup();

function close() {
  open.value = false;
  subMenuGroup.setOpenId(null);
}

function toggle() {
  if (disabled) {
    return;
  }
  if (open.value) {
    close();
  } else {
    open.value = true;
  }
}

provideMenuClose(close);

const triggerTitle = computed(() => title ?? t("Others"));

useOutsideAndEscapeDismiss(() => [anchorRef.value, menuRef.value], open, close);
usePopoverPosition(anchorRef, menuRef, open, close, {
  alignEnd: () => align === "end",
});

function onMenuKeyUp(event: KeyboardEvent) {
  if (event.key === "Enter" || event.key === " ") {
    close();
  }
}
</script>

<template>
  <div ref="anchor" class="menu-anchor">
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
        ref="menu"
        class="menu popover-menu"
        role="menu"
        @keyup="onMenuKeyUp"
      >
        <slot :close="close" />
      </div>
    </Teleport>
  </div>
</template>
