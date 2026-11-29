<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import { useIsMobile } from "../../app/context";
import AppBottomSheet from "./AppBottomSheet.vue";
import AppDialog from "./AppDialog.vue";

defineOptions({ inheritAttrs: false });

const {
  title = "",
  summary = "",
  closeOnClickModal = true,
  closeOnEscape = true,
  allowDismiss = true,
  contentClass,
} = defineProps<{
  title?: string;
  summary?: string;
  closeOnClickModal?: boolean;
  closeOnEscape?: boolean;
  allowDismiss?: boolean;
  contentClass?: string;
}>();

const open = defineModel<boolean>({ default: false });

const emit = defineEmits<{
  open: [];
  close: [];
}>();

defineSlots<{
  default?: (props: { close: () => void; presentation: "dialog" | "sheet" }) => unknown;
  "start-action"?: () => unknown;
  "end-action"?: () => unknown;
}>();

const isMobile = useIsMobile();
const presentation = shallowRef<"dialog" | "sheet">(isMobile.value ? "sheet" : "dialog");

watch(
  [open, isMobile],
  ([isOpen, mobile], [prevOpen]) => {
    if (isOpen && !prevOpen) {
      presentation.value = mobile ? "sheet" : "dialog";
    }
  },
  { flush: "sync" },
);

const dialogOpen = computed({
  get: () => open.value && presentation.value === "dialog",
  set: (value: boolean) => {
    if (!value) {
      open.value = false;
    }
  },
});

const sheetOpen = computed({
  get: () => open.value && presentation.value === "sheet",
  set: (value: boolean) => {
    if (!value) {
      open.value = false;
    }
  },
});

watch(open, (isOpen, prevOpen) => {
  if (isOpen && !prevOpen) {
    emit("open");
  } else if (!isOpen && prevOpen) {
    emit("close");
  }
});
</script>

<template>
  <AppDialog
    v-model="dialogOpen"
    :title="title"
    :summary="summary"
    :close-on-click-modal="closeOnClickModal"
    :close-on-escape="closeOnEscape"
    :content-class="contentClass"
  >
    <template #default="{ close }">
      <slot :close="close" presentation="dialog" />
    </template>
  </AppDialog>

  <AppBottomSheet
    v-model="sheetOpen"
    :title="title"
    :allow-dismiss="allowDismiss"
    :close-on-click-modal="closeOnClickModal"
  >
    <template v-if="$slots['start-action']" #start-action>
      <slot name="start-action" />
    </template>
    <template v-if="$slots['end-action']" #end-action>
      <slot name="end-action" />
    </template>
    <template #default="{ close }">
      <div :class="contentClass">
        <slot :close="close" presentation="sheet" />
      </div>
    </template>
  </AppBottomSheet>
</template>
