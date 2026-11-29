<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { MiuixCard } from "miuix-vue";

import { proxyDisplayType, urlTestDelayTone } from "../api/format";
import { useStream } from "../api/stream";
import { useApi } from "../app/context";
import { useDesktopHost } from "../app/desktop";
import { showError } from "../app/errorStore";
import { useI18n } from "../app/i18n";
import PageHeader from "../components/PageHeader.vue";
import StreamStates from "../components/StreamStates.vue";
import {
  AppCard,
  AppIcon,
  AppIconButton,
  AppMenuItem,
  AppSpinner,
  Badge,
  ContextMenuPopover,
  useContextMenu,
} from "../components/ui";
import type { Group, GroupItem } from "../gen/daemon/started_service_pb";
import styles from "./GroupsView.module.css";

const api = useApi();
const host = useDesktopHost();
const { t } = useI18n();
const groups = useStream(() => api.value.groups);

const testingMap = reactive<Record<string, boolean>>({});
const pendingExpand = reactive<Record<string, boolean | undefined>>({});
const pendingSelected = reactive<Record<string, string | undefined>>({});

watch(
  () => groups.value.data.groups,
  (list) => {
    for (const group of list) {
      if (pendingExpand[group.tag] === group.isExpand) {
        delete pendingExpand[group.tag];
      }
      if (pendingSelected[group.tag] === group.selected) {
        delete pendingSelected[group.tag];
      }
    }
  },
);

function isExpanded(group: Group): boolean {
  return pendingExpand[group.tag] ?? group.isExpand;
}

function selectedTag(group: Group): string {
  return pendingSelected[group.tag] ?? group.selected;
}

function toggleExpand(group: Group) {
  const next = !isExpanded(group);
  pendingExpand[group.tag] = next;
  api.value.setGroupExpand(group.tag, next).catch(() => {
    delete pendingExpand[group.tag];
  });
}

function runURLTest(tag: string) {
  testingMap[tag] = true;
  api.value
    .urlTest(tag)
    .catch(showError)
    .finally(() => {
      testingMap[tag] = false;
    });
}

function selectItem(group: Group, item: GroupItem) {
  if (!group.selectable || item.tag === selectedTag(group)) {
    return;
  }
  pendingSelected[group.tag] = item.tag;
  api.value.selectOutbound(group.tag, item.tag).catch((error: unknown) => {
    delete pendingSelected[group.tag];
    showError(error);
  });
}

const contextMenu = useContextMenu();
const contextItemTag = ref<string | null>(null);

function onItemContextMenu(tag: string, event: MouseEvent) {
  contextItemTag.value = tag;
  contextMenu.triggerAttrs.onContextmenu(event);
}

function onItemPointerDown(tag: string, event: PointerEvent) {
  contextItemTag.value = tag;
  contextMenu.triggerAttrs.onPointerdown(event);
}

function onContextUrlTest() {
  const tag = contextItemTag.value;
  if (tag !== null) {
    void api.value.urlTest(tag).catch(showError);
  }
}

function delayToneClass(delay: number): string | undefined {
  if (delay <= 0) {
    return undefined;
  }
  const tone = urlTestDelayTone(delay);
  return styles[tone];
}
</script>

<template>
  <div class="page">
    <PageHeader :title="t('Groups')" />

    <StreamStates
      :snapshot="groups"
      :loaded="groups.data.loaded"
      :empty="groups.data.groups.length === 0"
      empty-icon="folder"
      :empty-message="t('Empty groups')"
    />

    <div
      v-for="group in groups.data.groups"
      :key="group.tag"
      :class="[
        styles.groupCard,
        isExpanded(group) && styles.expanded,
        host !== null && styles.desktopSticky,
      ]"
    >
      <AppCard overflow-visible>
        <template #title>
          {{ group.tag }}
          <span :class="styles.groupType">{{ proxyDisplayType(group.type) }}</span>
        </template>

        <template #actions>
          <Badge>{{ group.items.length }}</Badge>
          <AppIconButton
            :title="t('URL test')"
            :disabled="testingMap[group.tag]"
            @click="runURLTest(group.tag)"
          >
            <AppSpinner v-if="testingMap[group.tag]" :size="16" />
            <AppIcon v-else name="speed" />
          </AppIconButton>
          <AppIconButton
            :title="isExpanded(group) ? t('Collapse') : t('Expand')"
            @click="toggleExpand(group)"
          >
            <AppIcon :name="isExpanded(group) ? 'expand_less' : 'expand_more'" />
          </AppIconButton>
        </template>

        <div v-if="isExpanded(group)" :class="styles.groupItems">
          <MiuixCard
            v-for="item in group.items"
            :key="item.tag"
            :press-feedback="group.selectable ? 'sink' : 'none'"
            :show-indication="group.selectable"
            :hold-down="contextMenu.open.value && contextItemTag === item.tag"
            :class="[
              styles.groupTile,
              item.tag === selectedTag(group) && styles.selected,
            ]"
            role="button"
            tabindex="0"
            :aria-pressed="item.tag === selectedTag(group)"
            @click="selectItem(group, item)"
            @keydown.enter.prevent="selectItem(group, item)"
            @keydown.space.prevent="selectItem(group, item)"
            @contextmenu="onItemContextMenu(item.tag, $event)"
            @pointerdown="onItemPointerDown(item.tag, $event)"
            @pointermove="contextMenu.triggerAttrs.onPointermove"
            @pointerup="contextMenu.triggerAttrs.onPointerup"
            @pointercancel="contextMenu.triggerAttrs.onPointercancel"
            @click.capture="contextMenu.triggerAttrs.onClickCapture"
          >
            <span :class="styles.itemTag">{{ item.tag }}</span>
            <span :class="styles.itemMeta">
              <span>{{ proxyDisplayType(item.type) }}</span>
              <span v-if="item.urlTestDelay > 0" :class="styles.delayWrap">
                <span :class="[styles.delayDot, delayToneClass(item.urlTestDelay)]" />
                <span :class="[styles.delayText, delayToneClass(item.urlTestDelay)]">
                  {{ item.urlTestDelay }}ms
                </span>
              </span>
            </span>
          </MiuixCard>
        </div>

        <div v-else :class="styles.groupDots">
          <span
            v-for="item in group.items"
            :key="item.tag"
            :class="[
              styles.groupDot,
              delayToneClass(item.urlTestDelay),
              item.tag === selectedTag(group) && styles.selected,
            ]"
            :title="`${item.tag}${item.urlTestDelay > 0 ? ` (${item.urlTestDelay}ms)` : ''}`"
          />
        </div>
      </AppCard>
    </div>

    <ContextMenuPopover
      :point="contextMenu.point.value"
      @update:point="contextMenu.point.value = $event"
    >
      <AppMenuItem icon="speed" @select="onContextUrlTest">
        {{ t("URL test") }}
      </AppMenuItem>
    </ContextMenuPopover>
  </div>
</template>
