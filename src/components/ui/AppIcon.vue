<script setup lang="ts">
import { computed } from "vue";
import { MiuixIcon } from "miuix-vue";
import {
  Add,
  Back,
  ChevronForward,
  Close,
  Copy,
  Delete,
  Download,
  Edit,
  ExpandLess,
  ExpandMore,
  FavoritesFill,
  Filter,
  Folder,
  Hide,
  Info,
  More,
  Ok,
  Pause,
  Play,
  Redo,
  Refresh,
  Search,
  Settings,
  Share,
  Show,
  Tune,
  Undo,
  UploadCloud,
  type ExtendedIcon,
  type MiuixIconWeight,
} from "miuix-vue/icons";

import { ICON_PATHS, type IconName } from "../iconPaths";

const MIUIX_ICON_MAP: Partial<Record<IconName, ExtendedIcon>> = {
  add: Add,
  arrow_back: Back,
  check: Ok,
  close: Close,
  content_copy: Copy,
  delete: Delete,
  download: Download,
  edit: Edit,
  expand_less: ExpandLess,
  expand_more: ExpandMore,
  favorite: FavoritesFill,
  filter_list: Filter,
  folder: Folder,
  info: Info,
  keyboard_arrow_right: ChevronForward,
  more_vert: More,
  pause: Pause,
  play_arrow: Play,
  redo: Redo,
  search: Search,
  settings: Settings,
  share: Share,
  sync: Refresh,
  tune: Tune,
  undo: Undo,
  upload: UploadCloud,
  visibility: Show,
  visibility_off: Hide,
};

const props = withDefaults(
  defineProps<{
    name: IconName;
    size?: number;
    color?: string;
    weight?: MiuixIconWeight;
  }>(),
  {
    size: 16,
    weight: "regular",
  },
);

const miuixIcon = computed(() => MIUIX_ICON_MAP[props.name]);
</script>

<template>
  <MiuixIcon
    class="icon"
    :size="size"
    :color="color"
    :icon="miuixIcon"
    :weight="weight"
    aria-hidden="true"
  >
    <svg v-if="!miuixIcon" viewBox="0 0 24 24" aria-hidden="true">
      <path :d="ICON_PATHS[name]" />
    </svg>
  </MiuixIcon>
</template>
