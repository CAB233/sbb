<script setup lang="ts">
import { shallowRef, useTemplateRef } from "vue";

import type { DesktopHost, DesktopProfile } from "../../app/desktop";
import { useI18n } from "../../app/i18n";
import { AppIcon, AppIconButton, AppMenu, AppMenuItem, AppSubMenu } from "../../components/ui";
import ProfileInfo from "./ProfileInfo.vue";
import ShareMenuItems from "./ShareMenuItems.vue";
import styles from "../ProfileViews.module.css";

const { host, profiles, selectedId, editing, updatingId } = defineProps<{
  host: DesktopHost;
  profiles: DesktopProfile[];
  selectedId: string | null;
  editing: boolean;
  updatingId: string | null;
}>();

const emit = defineEmits<{
  select: [id: string];
  edit: [profile: DesktopProfile];
  updateRemote: [profile: DesktopProfile];
  showQr: [profile: DesktopProfile];
  showQrs: [profile: DesktopProfile];
  remove: [id: string];
  reorder: [ids: string[]];
}>();

const { t } = useI18n();
const dragIndex = shallowRef<number | null>(null);
const listRef = useTemplateRef<HTMLDivElement>("listRef");

function reorderIndices(from: number, to: number) {
  if (to < 0 || to >= profiles.length || from === to) {
    return;
  }
  const ids = profiles.map((profile) => profile.id);
  const [moved] = ids.splice(from, 1);
  if (moved === undefined) {
    return;
  }
  ids.splice(to, 0, moved);
  emit("reorder", ids);
}

function startDrag(index: number, event: PointerEvent) {
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.setPointerCapture(event.pointerId);
  dragIndex.value = index;
}

function moveDrag(event: PointerEvent) {
  if (dragIndex.value === null || !listRef.value) {
    return;
  }
  const rows = Array.from(listRef.value.children) as HTMLElement[];
  const target = rows.findIndex((row) => {
    const rect = row.getBoundingClientRect();
    return event.clientY >= rect.top && event.clientY < rect.bottom;
  });
  if (target >= 0 && target !== dragIndex.value) {
    reorderIndices(dragIndex.value, target);
    dragIndex.value = target;
  }
}

function endDrag() {
  dragIndex.value = null;
}

function onHandleKeydown(index: number, event: KeyboardEvent) {
  if (event.key === "ArrowUp") {
    event.preventDefault();
    reorderIndices(index, index - 1);
  } else if (event.key === "ArrowDown") {
    event.preventDefault();
    reorderIndices(index, index + 1);
  }
}
</script>

<template>
  <div ref="listRef" :class="styles.profileList">
    <div
      v-for="(profile, index) in profiles"
      :key="profile.id"
      :class="[
        styles.profileRow,
        profile.id === selectedId && styles.selected,
        dragIndex === index && styles.dragging,
      ]"
    >
      <span
        v-if="editing"
        :class="styles.dragHandle"
        tabindex="0"
        role="button"
        :aria-label="profile.name"
        @pointerdown="startDrag(index, $event)"
        @pointermove="moveDrag"
        @pointerup="endDrag"
        @pointercancel="endDrag"
        @keydown="onHandleKeydown(index, $event)"
      >
        <AppIcon name="drag_handle" :size="14" />
      </span>
      <span v-else :class="styles.profileCheck">
        <AppIcon v-if="profile.id === selectedId" name="check" :size="16" />
      </span>

      <button
        type="button"
        :class="styles.profileRowMain"
        :disabled="editing"
        @click="emit('select', profile.id)"
      >
        <span :class="styles.profileRowName">{{ profile.name }}</span>
        <ProfileInfo :profile="profile" />
      </button>

      <div :class="styles.profileRowActions">
        <AppIconButton
          v-if="editing"
          danger
          :title="t('Delete')"
          @click="emit('remove', profile.id)"
        >
          <AppIcon name="delete" :size="16" />
        </AppIconButton>
        <span v-else-if="updatingId === profile.id" :class="['icon-button', styles.spin]">
          <AppIcon name="sync" :size="16" />
        </span>
        <AppMenu v-else icon="more_horiz">
          <AppMenuItem icon="edit" @select="emit('edit', profile)">
            {{ t("Edit") }}
          </AppMenuItem>
          <AppMenuItem
            v-if="profile.type === 'remote'"
            icon="sync"
            @select="emit('updateRemote', profile)"
          >
            {{ t("Update") }}
          </AppMenuItem>
          <AppSubMenu :label="t('Share')" icon="share">
            <ShareMenuItems
              :host="host"
              :profile="profile"
              @show-qr="emit('showQr', profile)"
              @show-qrs="emit('showQrs', profile)"
            />
          </AppSubMenu>
        </AppMenu>
      </div>
    </div>
  </div>
</template>
