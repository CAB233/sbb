<script setup lang="ts">
import { computed } from "vue";
import { IconArrowUpDown, MiuixIcon } from "miuix-vue";
import {
  Add,
  Back,
  Background,
  Backup,
  ChevronForward,
  Close,
  Close2,
  ConvertFile,
  Copy,
  Delete,
  Download,
  Edit,
  FavoritesFill,
  File,
  Filter,
  Folder,
  Forward,
  GridView,
  Hide,
  Info,
  Link,
  ListView,
  Merge,
  MindMap,
  More,
  Notes,
  Ok,
  Pause,
  Play,
  Redo,
  Refresh,
  Remove,
  Replace,
  Report,
  Scan,
  ScreenMirroring,
  Search,
  SearchDevice,
  Settings,
  Share,
  Show,
  Sidebar,
  Theme,
  Timer,
  Translate,
  Tune,
  Undo,
  Unpin,
  UploadCloud,
  type ExtendedIcon,
  type MiuixIconWeight,
} from "miuix-vue/icons";

import type { IconName } from "../iconPaths";

const MIUIX_ICON_MAP: Record<Exclude<IconName, "unfold_more">, ExtendedIcon> = {
  add: Add,
  arrow_back: Back,
  bolt: Timer,
  brightness_auto: Theme,
  bug_report: Report,
  cable: Link,
  check: Ok,
  close: Close,
  cloud_off: Remove,
  code: ConvertFile,
  computer: ScreenMirroring,
  content_copy: Copy,
  dark_mode: Hide,
  dashboard: GridView,
  delete: Delete,
  description: File,
  dns: ScreenMirroring,
  download: Download,
  drag_handle: ListView,
  edit: Edit,
  expand_less: ChevronForward,
  expand_more: ChevronForward,
  favorite: FavoritesFill,
  filter_list: Filter,
  folder: Folder,
  hub: MindMap,
  info: Info,
  keyboard_arrow_right: ChevronForward,
  language: Translate,
  light_mode: Show,
  logout: Remove,
  memory: Backup,
  menu: ListView,
  more_horiz: More,
  more_vert: More,
  network_check: SearchDevice,
  open_in_new: Forward,
  palette: Background,
  pause: Pause,
  play_arrow: Play,
  power_settings_new: Close2,
  qr_code: Scan,
  redo: Redo,
  route: Merge,
  router: MindMap,
  save: Download,
  schedule: Timer,
  search: Search,
  settings: Settings,
  share: Share,
  speed: SearchDevice,
  stop: Close2,
  swap_horiz: Replace,
  swap_vert: Link,
  sync: Refresh,
  terminal: Sidebar,
  text_snippet: Notes,
  tune: Tune,
  undo: Undo,
  upload: UploadCloud,
  upload_file: UploadCloud,
  usb: ScreenMirroring,
  usb_off: Unpin,
  visibility: Show,
  visibility_off: Hide,
  warning_amber: Report,
};

const {
  name,
  icon,
  size = 16,
  color,
  weight = "regular",
} = defineProps<{
  name?: IconName;
  icon?: ExtendedIcon;
  size?: number;
  color?: string;
  weight?: MiuixIconWeight;
}>();

const isUpDownArrow = computed(() => icon === undefined && name === "unfold_more");

const miuixIcon = computed<ExtendedIcon | undefined>(() => {
  if (icon !== undefined) {
    return icon;
  }
  if (name === undefined || name === "unfold_more") {
    return undefined;
  }
  return MIUIX_ICON_MAP[name];
});

const iconStyle = computed(() => {
  if (icon !== undefined) {
    return undefined;
  }
  if (name === "expand_less") {
    return { transform: "rotate(-90deg)" };
  }
  if (name === "expand_more" || name === "more_horiz") {
    return { transform: "rotate(90deg)" };
  }
  return undefined;
});
</script>

<template>
  <MiuixIcon
    class="icon"
    :style="iconStyle"
    :size="size"
    :color="color"
    :icon="miuixIcon"
    :weight="weight"
    aria-hidden="true"
  >
    <IconArrowUpDown v-if="isUpDownArrow" aria-hidden="true" />
  </MiuixIcon>
</template>
