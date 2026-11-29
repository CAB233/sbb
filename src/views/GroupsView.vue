<script setup lang="ts">
import { computed, reactive, shallowRef, watch } from "vue";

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
import styles from "./GroupsView.module.css";

interface GroupItemView {
  tag: string;
  displayType: string;
  selected: boolean;
  heldDown: boolean;
  delayText: string;
  delayTone: string | undefined;
  titleText: string;
}

interface GroupCardView {
  tag: string;
  displayType: string;
  selectable: boolean;
  expanded: boolean;
  testing: boolean;
  selectedTag: string;
  itemCount: number;
  fingerprint: string;
  items: GroupItemView[];
}

const api = useApi();
const host = useDesktopHost();
const { t } = useI18n();
const groups = useStream(() => api.value.groups);

const urlTestLabel = computed(() => t("URL test"));
const collapseLabel = computed(() => t("Collapse"));
const expandLabel = computed(() => t("Expand"));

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

const {
  point: contextMenuPoint,
  open: contextMenuOpen,
  close: closeContextMenu,
  triggerAttrs: contextTrigger,
} = useContextMenu();
const contextItemTag = shallowRef<string | null>(null);

const groupViews = computed<GroupCardView[]>(() => {
  const menuOpen = contextMenuOpen.value;
  const activeContextTag = contextItemTag.value;
  return groups.value.data.groups.map((group) => {
    const expanded = pendingExpand[group.tag] ?? group.isExpand;
    const selectedTag = pendingSelected[group.tag] ?? group.selected;
    const displayType = proxyDisplayType(group.type);
    const testing = Boolean(testingMap[group.tag]);
    const fingerprintParts = [
      displayType,
      group.selectable ? "1" : "0",
      expanded ? "1" : "0",
      testing ? "1" : "0",
      selectedTag,
    ];
    const items = group.items.map((item) => {
      const hasDelay = item.urlTestDelay > 0;
      const delayTone = hasDelay ? styles[urlTestDelayTone(item.urlTestDelay)] : undefined;
      const delayText = hasDelay ? `${item.urlTestDelay}ms` : "";
      const itemDisplayType = proxyDisplayType(item.type);
      const selected = item.tag === selectedTag;
      const heldDown = menuOpen && activeContextTag === item.tag;
      fingerprintParts.push(
        `${item.tag}\0${itemDisplayType}\0${selected ? "1" : "0"}\0${heldDown ? "1" : "0"}\0${delayText}`,
      );
      return {
        tag: item.tag,
        displayType: itemDisplayType,
        selected,
        heldDown,
        delayText,
        delayTone,
        titleText: hasDelay ? `${item.tag} (${delayText})` : item.tag,
      };
    });
    return {
      tag: group.tag,
      displayType,
      selectable: group.selectable,
      expanded,
      testing,
      selectedTag,
      itemCount: group.items.length,
      fingerprint: fingerprintParts.join("\n"),
      items,
    };
  });
});

function toggleExpand(group: GroupCardView) {
  const next = !group.expanded;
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

function selectItem(group: GroupCardView, item: GroupItemView) {
  if (!group.selectable || item.tag === group.selectedTag) {
    return;
  }
  pendingSelected[group.tag] = item.tag;
  api.value.selectOutbound(group.tag, item.tag).catch((error: unknown) => {
    delete pendingSelected[group.tag];
    showError(error);
  });
}

function onItemContextMenu(tag: string, event: MouseEvent) {
  contextItemTag.value = tag;
  contextTrigger.onContextmenu(event);
}

function onItemPointerDown(tag: string, event: PointerEvent) {
  contextItemTag.value = tag;
  contextTrigger.onPointerdown(event);
}

function onContextUrlTest() {
  const tag = contextItemTag.value;
  if (tag !== null) {
    void api.value.urlTest(tag).catch(showError);
  }
}
</script>

<template>
  <div class="page">
    <PageHeader :title="t('Groups')" />

    <StreamStates
      :snapshot="groups"
      :loaded="groups.data.loaded"
      :empty="groupViews.length === 0"
      empty-icon="folder"
      :empty-message="t('Empty groups')"
    />

    <div
      v-for="group in groupViews"
      :key="group.tag"
      v-memo="[group.fingerprint, host !== null, urlTestLabel, collapseLabel, expandLabel]"
      :class="[
        styles.groupCard,
        group.expanded && styles.expanded,
        host !== null && styles.desktopSticky,
      ]"
    >
      <AppCard overflow-visible>
        <template #title>
          {{ group.tag }}
          <span :class="styles.groupType">{{ group.displayType }}</span>
        </template>

        <template #actions>
          <Badge>{{ group.itemCount }}</Badge>
          <AppIconButton
            :title="urlTestLabel"
            :disabled="group.testing"
            @click="runURLTest(group.tag)"
          >
            <AppSpinner v-if="group.testing" :size="16" />
            <AppIcon v-else name="speed" />
          </AppIconButton>
          <AppIconButton
            :title="group.expanded ? collapseLabel : expandLabel"
            @click="toggleExpand(group)"
          >
            <AppIcon :name="group.expanded ? 'expand_less' : 'expand_more'" />
          </AppIconButton>
        </template>

        <div v-if="group.expanded" :class="styles.groupItems">
          <button
            v-for="item in group.items"
            :key="item.tag"
            type="button"
            :class="[
              styles.groupTile,
              group.selectable && styles.selectable,
              item.selected && styles.selected,
              item.heldDown && styles.heldDown,
            ]"
            :aria-pressed="item.selected"
            @click="selectItem(group, item)"
            @contextmenu="onItemContextMenu(item.tag, $event)"
            @pointerdown="onItemPointerDown(item.tag, $event)"
            @pointermove="contextTrigger.onPointermove"
            @pointerup="contextTrigger.onPointerup"
            @pointercancel="contextTrigger.onPointercancel"
            @click.capture="contextTrigger.onClickCapture"
          >
            <span :class="styles.itemTag">{{ item.tag }}</span>
            <span :class="styles.itemMeta">
              <span>{{ item.displayType }}</span>
              <span v-if="item.delayText !== ''" :class="styles.delayWrap">
                <span :class="[styles.delayDot, item.delayTone]" />
                <span :class="[styles.delayText, item.delayTone]">
                  {{ item.delayText }}
                </span>
              </span>
            </span>
          </button>
        </div>

        <div v-else :class="styles.groupDots">
          <span
            v-for="item in group.items"
            :key="item.tag"
            :class="[
              styles.groupDot,
              item.delayTone,
              item.selected && styles.selected,
            ]"
            :title="item.titleText"
          />
        </div>
      </AppCard>
    </div>

    <ContextMenuPopover
      :point="contextMenuPoint"
      @close="closeContextMenu"
    >
      <AppMenuItem icon="speed" @select="onContextUrlTest">
        {{ t("URL test") }}
      </AppMenuItem>
    </ContextMenuPopover>
  </div>
</template>
