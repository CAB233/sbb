<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, useTemplateRef, watch } from "vue";

import type { DaemonApi } from "../../api/daemon";
import { urlTestDelayTone } from "../../api/format";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import type { Group } from "../../gen/daemon/started_service_pb";
import { AppIcon, AppSpinner } from "../ui";
import styles from "../../TrayMenu.module.css";
import { alignCascadeToParent, HOVER_CLOSE_DELAY } from "./trayAlign";

const { groups, api } = defineProps<{
  groups: readonly Group[];
  api: DaemonApi;
}>();

const emit = defineEmits<{
  mouseenter: [];
  mouseleave: [];
}>();

const { t } = useI18n();

const cascadeRef = useTemplateRef<HTMLDivElement>("cascade");
const activeGroupTag = shallowRef<string | null>(null);
const testingAll = shallowRef(false);
const testingGroupTag = shallowRef<string | null>(null);

let groupCloseTimer: number | null = null;

function cancelGroupClose() {
  if (groupCloseTimer !== null) {
    clearTimeout(groupCloseTimer);
    groupCloseTimer = null;
  }
}

function openGroup(tag: string) {
  cancelGroupClose();
  activeGroupTag.value = tag;
}

function closeGroup() {
  cancelGroupClose();
  activeGroupTag.value = null;
}

function scheduleGroupClose() {
  cancelGroupClose();
  groupCloseTimer = window.setTimeout(closeGroup, HOVER_CLOSE_DELAY);
}

onBeforeUnmount(cancelGroupClose);

const activeGroup = computed<Group | null>(
  () => groups.find((group) => group.tag === activeGroupTag.value) ?? null,
);

const largestGroup = computed<Group | null>(() =>
  groups.reduce<Group | null>(
    (largest, group) =>
      largest === null || group.items.length > largest.items.length ? group : largest,
    null,
  ),
);

watch(
  [activeGroup, () => groups],
  () => {
    if (activeGroup.value !== null) {
      alignCascadeToParent(cascadeRef.value, "2");
    }
  },
  { flush: "post" },
);

function runUrlTestAll() {
  testingAll.value = true;
  void Promise.all(groups.map((group) => api.urlTest(group.tag)))
    .catch(showError)
    .finally(() => {
      testingAll.value = false;
    });
}

function closeAllConnections() {
  void api.closeAllConnections().catch(showError);
}

function runGroupUrlTest(tag: string) {
  testingGroupTag.value = tag;
  void api
    .urlTest(tag)
    .catch(showError)
    .finally(() => {
      if (testingGroupTag.value === tag) {
        testingGroupTag.value = null;
      }
    });
}

function selectOutbound(group: Group, tag: string) {
  if (tag === group.selected) {
    return;
  }
  void api.selectOutbound(group.tag, tag).catch(showError);
}

function onGroupParentKeyDown(event: KeyboardEvent, tag: string) {
  if (event.key === "ArrowRight" || event.key === "Enter") {
    event.preventDefault();
    openGroup(tag);
  }
}

function onNodeRowKeyDown(event: KeyboardEvent) {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    event.stopPropagation();
    closeGroup();
  }
}

function delayToneClass(delay: number): string {
  const tone = urlTestDelayTone(delay);
  return styles[tone] ?? "";
}
</script>

<template>
  <div
    ref="cascade"
    :class="styles.cascade"
    data-tray-cascade-level="1"
    @mouseenter="emit('mouseenter')"
    @mouseleave="emit('mouseleave')"
  >
    <div :class="styles.submenu">
      <button
        type="button"
        :class="styles.row"
        :disabled="testingAll"
        @mouseenter="closeGroup"
        @click="runUrlTestAll"
      >
        <span :class="styles.rowIcon">
          <AppSpinner
            v-if="testingAll"
            :size="14"
          />
          <AppIcon
            v-else
            name="speed"
            :size="16"
          />
        </span>
        <span :class="styles.rowLabel">{{ t("URLTest All") }}</span>
      </button>
      <button
        type="button"
        :class="styles.row"
        @mouseenter="closeGroup"
        @click="closeAllConnections"
      >
        <span :class="styles.rowIcon">
          <AppIcon
            name="close"
            :size="16"
          />
        </span>
        <span :class="styles.rowLabel">{{ t("Close All Connections") }}</span>
      </button>
      <div :class="styles.section">
        <button
          v-for="group in groups"
          :key="group.tag"
          type="button"
          :class="[styles.row, activeGroupTag === group.tag && styles.rowActive]"
          aria-haspopup="menu"
          :aria-expanded="activeGroupTag === group.tag"
          data-tray-submenu-parent="2"
          :data-tray-submenu-active="activeGroupTag === group.tag"
          @mouseenter="openGroup(group.tag)"
          @click="openGroup(group.tag)"
          @keydown="onGroupParentKeyDown($event, group.tag)"
        >
          <span :class="styles.rowLabel">{{ group.tag }}</span>
          <span
            v-if="group.selected !== ''"
            :class="styles.rowDetail"
          >
            {{ group.selected }}
          </span>
          <AppIcon
            name="keyboard_arrow_right"
            :size="16"
          />
        </button>
      </div>
    </div>

    <div
      :class="[styles.nodeSlot, activeGroup === null && styles.nodeSlotInactive]"
      @mouseenter="cancelGroupClose"
      @mouseleave="scheduleGroupClose"
    >
      <div
        v-if="largestGroup !== null"
        :class="[styles.submenu, styles.submenuPlaceholder]"
        aria-hidden="true"
      >
        <div :class="styles.row">
          <span :class="styles.rowIcon" />
          <span :class="styles.rowLabel">URLTest</span>
        </div>
        <div :class="styles.submenuList">
          <div
            v-for="item in largestGroup.items"
            :key="item.tag"
            :class="styles.row"
          >
            <span :class="styles.rowIcon" />
            <span :class="styles.rowLabel">{{ item.tag }}</span>
            <span
              v-if="item.urlTestDelay > 0"
              :class="styles.delay"
            >
              {{ item.urlTestDelay }}ms
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="activeGroup !== null"
        :class="styles.submenu"
        data-tray-cascade-level="2"
      >
        <button
          type="button"
          :class="styles.row"
          :disabled="testingGroupTag === activeGroup.tag"
          @click="runGroupUrlTest(activeGroup.tag)"
          @keydown="onNodeRowKeyDown"
        >
          <span :class="styles.rowIcon">
            <AppSpinner
              v-if="testingGroupTag === activeGroup.tag"
              :size="14"
            />
            <AppIcon
              v-else
              name="speed"
              :size="16"
            />
          </span>
          <span :class="styles.rowLabel">{{ t("URLTest") }}</span>
        </button>
        <div :class="styles.submenuList">
          <button
            v-for="item in activeGroup.items"
            :key="item.tag"
            type="button"
            :class="styles.row"
            @click="selectOutbound(activeGroup, item.tag)"
            @keydown="onNodeRowKeyDown"
          >
            <span :class="styles.rowIcon">
              <AppIcon
                v-if="item.tag === activeGroup.selected"
                name="check"
                :size="16"
              />
            </span>
            <span :class="styles.rowLabel">{{ item.tag }}</span>
            <span
              v-if="item.urlTestDelay > 0"
              :class="[styles.delay, delayToneClass(item.urlTestDelay)]"
            >
              {{ item.urlTestDelay }}ms
            </span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
