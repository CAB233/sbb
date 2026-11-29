<script setup lang="ts">
import { computed, ref, shallowRef, watch, watchEffect } from "vue";
import { MiuixSwitch } from "miuix-vue";

import { formatBytes, formatMemoryBytes } from "../api/format";
import { useStream, type StreamSnapshot, type StreamStore } from "../api/stream";
import { useApi, useIsMobile } from "../app/context";
import {
  DASHBOARD_CARDS,
  groupCardRows,
  isDashboardCardId,
  loadDashboardCardsConfig,
  moveCard,
  orderedEnabledCards,
  resetDashboardCardsConfig,
  saveDashboardCardsConfig,
  toggleCard,
  type DashboardCardId,
  type DashboardCardsConfig,
} from "../app/dashboardCards";
import { useLocalDesktopHost } from "../app/desktop";
import { showError } from "../app/errorStore";
import { usePendingValue } from "../app/hooks";
import { useI18n } from "../app/i18n";
import PageHeader from "../components/PageHeader.vue";
import StreamBanner from "../components/StreamBanner.vue";
import {
  AdaptiveSegmented,
  AppBottomSheet,
  AppButton,
  AppCard,
  AppDialog,
  AppIcon,
  AppIconButton,
  DataLine,
  EmptyState,
  Sparkline,
} from "../components/ui";
import { ServiceStatus_Type } from "../gen/daemon/started_service_pb";
import { ProfileCard, SystemProxyCard } from "./ProfileViews";
import styles from "./OverviewView.module.css";

function useConditionalStream<T>(
  getStore: () => StreamStore<T>,
  isEnabled: () => boolean,
) {
  const snapshot = shallowRef<StreamSnapshot<T>>(getStore().getSnapshot());
  watchEffect((onCleanup) => {
    const store = getStore();
    if (!isEnabled()) {
      snapshot.value = store.getSnapshot();
      return;
    }
    snapshot.value = store.getSnapshot();
    const unsubscribe = store.subscribe(() => {
      snapshot.value = store.getSnapshot();
    });
    onCleanup(unsubscribe);
  });
  return snapshot;
}

const api = useApi();
const { t } = useI18n();
const host = useLocalDesktopHost();
const isMobile = useIsMobile();
const serviceStatus = useStream(() => api.value.serviceStatus);

const cardsConfig = ref<DashboardCardsConfig>(
  loadDashboardCardsConfig(host.value !== null),
);
watch(
  () => host.value !== null,
  (desktop) => {
    cardsConfig.value = loadDashboardCardsConfig(desktop);
  },
);

const managing = ref(false);
const statusType = computed(() => serviceStatus.value.data.status?.status);
const started = computed(() => statusType.value === ServiceStatus_Type.STARTED);

const stateLabel = computed<string | null>(() => {
  if (serviceStatus.value.phase !== "active" || started.value) {
    return null;
  }
  switch (statusType.value) {
    case ServiceStatus_Type.STARTING:
      return t("Service starting...");
    case ServiceStatus_Type.STOPPING:
      return t("Service stopping...");
    case ServiceStatus_Type.FATAL:
      return t("Service failed to start");
    default:
      return t("Service not started");
  }
});

const status = useConditionalStream(
  () => api.value.status,
  () => started.value,
);
const clashMode = useConditionalStream(
  () => api.value.clashMode,
  () => started.value,
);

const [currentMode, setPendingMode] = usePendingValue(
  () => clashMode.value.data.currentMode,
);

const current = computed(() => status.value.data.current);
const trafficAvailable = computed(() => current.value?.trafficAvailable ?? false);
const modeList = computed(() => clashMode.value.data.modeList);
const modeOptions = computed(() =>
  modeList.value.map((mode) => ({ value: mode, label: mode })),
);

function isCardVisible(card: string): boolean {
  switch (card) {
    case "systemProxy":
    case "profile":
      return host.value !== null;
    case "clashMode":
      return modeList.value.length > 1;
    default:
      return true;
  }
}

const visibleCards = computed(() =>
  orderedEnabledCards(cardsConfig.value).filter(isCardVisible),
);

const wideCards = computed(
  () =>
    new Set(
      groupCardRows(visibleCards.value)
        .filter((row) => row.length === 1)
        .flat(),
    ),
);

const showProfileWhenStopped = computed(
  () =>
    host.value !== null &&
    orderedEnabledCards(cardsConfig.value).includes("profile"),
);

function onSelectMode(mode: string) {
  setPendingMode(mode);
  api.value.setClashMode(mode).catch((error: unknown) => {
    setPendingMode(null);
    showError(error);
  });
}

function updateCardsConfig(next: DashboardCardsConfig) {
  saveDashboardCardsConfig(next);
  cardsConfig.value = next;
}

const enabledSet = computed(() => new Set(cardsConfig.value.enabled));

interface ManagedCardItem {
  id: DashboardCardId;
  index: number;
  icon: (typeof DASHBOARD_CARDS)[DashboardCardId]["icon"];
  title: string;
  permanent: boolean;
  enabled: boolean;
}

const managedCards = computed<ManagedCardItem[]>(() => {
  const result: ManagedCardItem[] = [];
  cardsConfig.value.order.forEach((card, index) => {
    if (!isDashboardCardId(card)) {
      return;
    }
    const entry = DASHBOARD_CARDS[card];
    const permanent = entry.permanent === true;
    result.push({
      id: card,
      index,
      icon: entry.icon,
      title: t(entry.title),
      permanent,
      enabled: permanent || enabledSet.value.has(card),
    });
  });
  return result;
});

const dragIndex = ref<number | null>(null);
const dialogListRef = ref<HTMLDivElement | null>(null);
const sheetListRef = ref<HTMLDivElement | null>(null);

function startDrag(index: number, event: PointerEvent) {
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.setPointerCapture(event.pointerId);
  dragIndex.value = index;
}

function moveDrag(listEl: HTMLDivElement | null, event: PointerEvent) {
  if (dragIndex.value === null || !listEl) {
    return;
  }
  const rows = Array.from(listEl.children) as HTMLElement[];
  const target = rows.findIndex((row) => {
    const rect = row.getBoundingClientRect();
    return event.clientY >= rect.top && event.clientY < rect.bottom;
  });
  if (target >= 0 && target !== dragIndex.value) {
    updateCardsConfig(moveCard(cardsConfig.value, dragIndex.value, target));
    dragIndex.value = target;
  }
}

function endDrag() {
  dragIndex.value = null;
}

function moveItem(index: number, delta: number) {
  const target = index + delta;
  if (target < 0 || target >= cardsConfig.value.order.length) {
    return;
  }
  updateCardsConfig(moveCard(cardsConfig.value, index, target));
}

function onToggleCard(card: DashboardCardId) {
  updateCardsConfig(toggleCard(cardsConfig.value, card));
}

function onResetCards() {
  updateCardsConfig(resetDashboardCardsConfig(host.value !== null));
}

function onManagingChange(value: boolean) {
  if (!value) {
    dragIndex.value = null;
  }
  managing.value = value;
}
</script>

<template>
  <div class="page">
    <PageHeader :title="t('Overview')">
      <template v-if="started" #actions>
        <AppIconButton
          :title="t('Dashboard Items')"
          @click="managing = true"
        >
          <AppIcon name="tune" />
        </AppIconButton>
      </template>
    </PageHeader>

    <StreamBanner :snapshot="serviceStatus" />

    <div v-if="started" :class="styles.cardGrid">
      <template v-for="card in visibleCards" :key="card">
        <AppCard
          v-if="card === 'uploadTraffic'"
          icon="upload"
          :title="t('Upload')"
          :wide="wideCards.has(card)"
        >
          <div :class="styles.metric">
            {{ trafficAvailable ? `${formatBytes(Number(current?.uplink ?? 0))}/s` : "..." }}
          </div>
          <div :class="styles.metricSub">
            {{ trafficAvailable ? formatBytes(Number(current?.uplinkTotal ?? 0)) : "..." }}
          </div>
          <Sparkline :data="status.data.uplinkHistory" />
        </AppCard>

        <AppCard
          v-else-if="card === 'downloadTraffic'"
          icon="download"
          :title="t('Download')"
          :wide="wideCards.has(card)"
        >
          <div :class="styles.metric">
            {{ trafficAvailable ? `${formatBytes(Number(current?.downlink ?? 0))}/s` : "..." }}
          </div>
          <div :class="styles.metricSub">
            {{ trafficAvailable ? formatBytes(Number(current?.downlinkTotal ?? 0)) : "..." }}
          </div>
          <Sparkline :data="status.data.downlinkHistory" />
        </AppCard>

        <AppCard
          v-else-if="card === 'status'"
          icon="bug_report"
          :title="t('Status')"
          :wide="wideCards.has(card)"
        >
          <DataLine
            :label="t('Memory')"
            :value="current ? formatMemoryBytes(current.memory) : '...'"
            mono
          />
          <DataLine
            :label="t('Goroutines')"
            :value="current ? current.goroutines : '...'"
            mono
          />
        </AppCard>

        <AppCard
          v-else-if="card === 'connections'"
          icon="cable"
          :title="t('Connections')"
          :wide="wideCards.has(card)"
        >
          <DataLine
            :label="t('Inbound')"
            :value="current ? current.connectionsIn : '...'"
            mono
          />
          <DataLine
            :label="t('Outbound')"
            :value="current ? current.connectionsOut : '...'"
            mono
          />
        </AppCard>

        <SystemProxyCard
          v-else-if="card === 'systemProxy' && host !== null"
          class="wide"
          :host="host"
        />

        <AppCard
          v-else-if="card === 'clashMode' && modeList.length > 1"
          icon="route"
          :title="t('Mode')"
          wide
        >
          <AdaptiveSegmented
            :options="modeOptions"
            :model-value="currentMode"
            @update:model-value="onSelectMode"
          />
        </AppCard>

        <ProfileCard
          v-else-if="card === 'profile' && host !== null"
          class="wide"
          :host="host"
        />
      </template>
    </div>

    <div v-else-if="host !== null" :class="styles.cardGrid">
      <ProfileCard v-if="showProfileWhenStopped" class="wide" :host="host" />
    </div>

    <EmptyState v-else-if="stateLabel !== null" icon="dashboard">
      {{ stateLabel }}
    </EmptyState>

    <AppDialog
      :model-value="managing && !isMobile"
      :title="t('Dashboard Items')"
      @update:model-value="onManagingChange"
    >
      <div ref="dialogListRef" :class="styles.cardManageList">
        <div
          v-for="item in managedCards"
          :key="item.id"
          :class="[styles.cardManageRow, dragIndex === item.index && styles.dragging]"
        >
          <span
            :class="styles.dragHandle"
            @pointerdown="startDrag(item.index, $event)"
            @pointermove="moveDrag(dialogListRef, $event)"
            @pointerup="endDrag"
            @pointercancel="endDrag"
          >
            <AppIcon name="drag_handle" :size="14" />
          </span>
          <AppIcon :name="item.icon" :size="16" :class="styles.rowIcon" />
          <span :class="styles.cardManageTitle">{{ item.title }}</span>
          <span :class="styles.reorderButtons">
            <AppIconButton
              :class="styles.reorderButton"
              :aria-label="t('Arrow up')"
              :disabled="item.index === 0"
              @click="moveItem(item.index, -1)"
            >
              <AppIcon name="expand_less" :size="14" />
            </AppIconButton>
            <AppIconButton
              :class="styles.reorderButton"
              :aria-label="t('Arrow down')"
              :disabled="item.index === cardsConfig.order.length - 1"
              @click="moveItem(item.index, 1)"
            >
              <AppIcon name="expand_more" :size="14" />
            </AppIconButton>
          </span>
          <MiuixSwitch
            :model-value="item.enabled"
            :disabled="item.permanent"
            :aria-label="item.title"
            @update:model-value="onToggleCard(item.id)"
          />
        </div>
      </div>
      <div class="row-actions dialog-actions">
        <AppButton
          variant="danger"
          :class="styles.resetButton"
          @click="onResetCards"
        >
          {{ t("Reset") }}
        </AppButton>
        <AppButton variant="primary" @click="onManagingChange(false)">
          {{ t("Done") }}
        </AppButton>
      </div>
    </AppDialog>

    <AppBottomSheet
      :model-value="managing && isMobile"
      :title="t('Dashboard Items')"
      @update:model-value="onManagingChange"
    >
      <div ref="sheetListRef" :class="styles.cardManageList">
        <div
          v-for="item in managedCards"
          :key="item.id"
          :class="[styles.cardManageRow, dragIndex === item.index && styles.dragging]"
        >
          <span
            :class="styles.dragHandle"
            @pointerdown="startDrag(item.index, $event)"
            @pointermove="moveDrag(sheetListRef, $event)"
            @pointerup="endDrag"
            @pointercancel="endDrag"
          >
            <AppIcon name="drag_handle" :size="14" />
          </span>
          <AppIcon :name="item.icon" :size="16" :class="styles.rowIcon" />
          <span :class="styles.cardManageTitle">{{ item.title }}</span>
          <span :class="styles.reorderButtons">
            <AppIconButton
              :class="styles.reorderButton"
              :aria-label="t('Arrow up')"
              :disabled="item.index === 0"
              @click="moveItem(item.index, -1)"
            >
              <AppIcon name="expand_less" :size="14" />
            </AppIconButton>
            <AppIconButton
              :class="styles.reorderButton"
              :aria-label="t('Arrow down')"
              :disabled="item.index === cardsConfig.order.length - 1"
              @click="moveItem(item.index, 1)"
            >
              <AppIcon name="expand_more" :size="14" />
            </AppIconButton>
          </span>
          <MiuixSwitch
            :model-value="item.enabled"
            :disabled="item.permanent"
            :aria-label="item.title"
            @update:model-value="onToggleCard(item.id)"
          />
        </div>
      </div>
      <div class="row-actions dialog-actions" :class="styles.sheetFooter">
        <AppButton
          variant="danger"
          :class="styles.resetButton"
          @click="onResetCards"
        >
          {{ t("Reset") }}
        </AppButton>
        <AppButton variant="primary" @click="onManagingChange(false)">
          {{ t("Done") }}
        </AppButton>
      </div>
    </AppBottomSheet>
  </div>
</template>
