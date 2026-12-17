<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch, type Component } from "vue";

import type { ServersState } from "../../api/config";
import type { AccentPreference, ThemePreference } from "../../app/context";
import { useSwipeNavigation, type NavStep, type PagerPeekSide } from "../../app/navGestures";
import { isTopLevelPage, type Route, type TopLevelPage } from "../../app/router";
import styles from "../../App.module.css";
import ConnectionsView from "../../views/ConnectionsView.vue";
import {
  CrashReportDetailView,
  CrashReportFileView,
  CrashReportListView,
} from "../../views/CrashReportsView";
import GroupsView from "../../views/GroupsView.vue";
import LogsView from "../../views/LogsView.vue";
import {
  OOMReportDetailView,
  OOMReportFileView,
  OOMReportListView,
} from "../../views/OOMReportsView";
import OpenConnectView from "../../views/OpenConnectView.vue";
import OpenVPNView from "../../views/OpenVPNView.vue";
import OverviewView from "../../views/OverviewView.vue";
import {
  PowerReportDetailView,
  PowerReportFileView,
  PowerReportListView,
} from "../../views/PowerReportsView";
import {
  AppSettingsView,
  CoreView,
  PreferencesView,
  ServersView,
  SettingsView,
  TerminalConfigurationView,
  TerminalThemeEditorView,
  TerminalThemePickerView,
} from "../../views/SettingsView";
import { TaildropView } from "../../views/TaildropView";
import TailscaleEndpointView from "../../views/TailscaleView.vue";
import { NetworkQualityView, STUNTestView, ToolsView } from "../../views/ToolsView";
import UsbipView from "../../views/UsbipView.vue";

const TOP_LEVEL_VIEWS: Record<TopLevelPage, Component> = {
  overview: OverviewView,
  groups: GroupsView,
  connections: ConnectionsView,
  logs: LogsView,
  tools: ToolsView,
  settings: SettingsView,
};

const {
  route,
  theme,
  accent,
  serversState,
  prevPage = null,
  nextPage = null,
} = defineProps<{
  route: Route;
  theme: ThemePreference;
  accent: AccentPreference;
  serversState: ServersState;
  prevPage?: TopLevelPage | null;
  nextPage?: TopLevelPage | null;
}>();

const emit = defineEmits<{
  themeChange: [theme: ThemePreference];
  accentChange: [accent: AccentPreference];
  serversChange: [state: ServersState];
  swipeStep: [step: NavStep];
}>();

const contentRef = useTemplateRef<HTMLElement>("content");
const trackRef = useTemplateRef<HTMLDivElement>("track");
const suppressedEnterPage = shallowRef<TopLevelPage | null>(null);

const activeTopLevelPage = computed<TopLevelPage | null>(() =>
  isTopLevelPage(route.page) ? route.page : null,
);

const pagerEnabled = computed(
  () => activeTopLevelPage.value !== null && prevPage !== null && nextPage !== null,
);

const { phase, offsetPx, peekSide, peekStep, acknowledgeNavigation, reset } = useSwipeNavigation(
  contentRef,
  {
    enabled: pagerEnabled,
    track: trackRef,
    onCommit: (step) => emit("swipeStep", step),
  },
);

watch(
  () => route.page,
  (nextRoutePage) => {
    if (phase.value === "awaiting-route" && isTopLevelPage(nextRoutePage)) {
      suppressedEnterPage.value = nextRoutePage;
      acknowledgeNavigation();
    } else {
      suppressedEnterPage.value = null;
      reset();
    }
  },
);

interface PagerPaneItem {
  page: TopLevelPage;
  slot: "center" | PagerPeekSide;
  isPeek: boolean;
  suppressEnter: boolean;
}

const visiblePanes = computed<PagerPaneItem[]>(() => {
  const activePage = activeTopLevelPage.value;
  if (activePage === null) {
    return [];
  }
  const panes: PagerPaneItem[] = [
    {
      page: activePage,
      slot: "center",
      isPeek: false,
      suppressEnter: suppressedEnterPage.value === activePage,
    },
  ];
  if (peekSide.value !== null && peekStep.value !== null) {
    const neighbor = peekStep.value === 1 ? nextPage : prevPage;
    if (neighbor !== null && neighbor !== activePage) {
      panes.push({
        page: neighbor,
        slot: peekSide.value,
        isPeek: true,
        suppressEnter: true,
      });
    }
  }
  return panes;
});

const pagerTrackClasses = computed(() => [
  styles.pagerTrack,
  (phase.value === "dragging" || phase.value === "awaiting-route") && styles.pagerTrackDragging,
  (phase.value === "settling-cancel" || phase.value === "settling-commit") &&
    styles.pagerTrackSettling,
]);

const pagerTrackStyle = computed(() =>
  phase.value === "idle" ? undefined : { "--pager-offset": `${offsetPx.value}px` },
);
</script>

<template>
  <main
    v-if="pagerEnabled"
    ref="content"
    :class="[styles.content, styles.pagerContent]"
  >
    <div
      ref="track"
      :class="pagerTrackClasses"
      :style="pagerTrackStyle"
    >
      <div
        v-for="pane in visiblePanes"
        :key="pane.page"
        :class="[
          styles.pagerPane,
          pane.slot === 'left' && styles.pagerPaneLeft,
          pane.slot === 'right' && styles.pagerPaneRight,
          pane.suppressEnter && styles.pagerPaneStatic,
        ]"
        :aria-hidden="pane.isPeek || undefined"
      >
        <component :is="TOP_LEVEL_VIEWS[pane.page]" />
      </div>
    </div>
  </main>

  <main
    v-else
    :class="styles.content"
  >
    <OverviewView v-if="route.page === 'overview'" />
    <GroupsView v-else-if="route.page === 'groups'" />
    <ConnectionsView v-else-if="route.page === 'connections'" />
    <LogsView v-else-if="route.page === 'logs'" />
    <ToolsView v-else-if="route.page === 'tools'" />
    <NetworkQualityView v-else-if="route.page === 'tools/network-quality'" />
    <STUNTestView v-else-if="route.page === 'tools/stun'" />
    <TailscaleEndpointView
      v-else-if="route.page === 'tools/tailscale'"
      :tag="route.tag"
    />
    <TaildropView
      v-else-if="route.page === 'tools/tailscale/taildrop'"
      :tag="route.tag"
    />
    <UsbipView
      v-else-if="route.page === 'tools/usbip'"
      :tag="route.tag"
    />
    <OpenConnectView
      v-else-if="route.page === 'tools/openconnect'"
      :tag="route.tag"
    />
    <OpenVPNView
      v-else-if="route.page === 'tools/openvpn'"
      :tag="route.tag"
    />
    <CrashReportListView v-else-if="route.page === 'tools/crash-reports'" />
    <CrashReportDetailView
      v-else-if="route.page === 'tools/crash-reports/detail'"
      :name="route.name"
      :crashed-at="route.crashedAt"
    />
    <CrashReportFileView
      v-else-if="route.page === 'tools/crash-reports/file'"
      :name="route.name"
      :file="route.file"
      :crashed-at="route.crashedAt"
    />
    <OOMReportListView v-else-if="route.page === 'tools/oom-reports'" />
    <OOMReportDetailView
      v-else-if="route.page === 'tools/oom-reports/detail'"
      :name="route.name"
      :recorded-at="route.recordedAt"
    />
    <OOMReportFileView
      v-else-if="route.page === 'tools/oom-reports/file'"
      :name="route.name"
      :file="route.file"
      :recorded-at="route.recordedAt"
    />
    <PowerReportListView v-else-if="route.page === 'tools/power-reports'" />
    <PowerReportDetailView
      v-else-if="route.page === 'tools/power-reports/detail'"
      :name="route.name"
      :recorded-at="route.recordedAt"
    />
    <PowerReportFileView
      v-else-if="route.page === 'tools/power-reports/file'"
      :name="route.name"
      :file="route.file"
      :recorded-at="route.recordedAt"
    />
    <SettingsView v-else-if="route.page === 'settings'" />
    <AppSettingsView
      v-else-if="route.page === 'settings/app'"
      :theme="theme"
      :accent="accent"
      @theme-change="emit('themeChange', $event)"
      @accent-change="emit('accentChange', $event)"
    />
    <CoreView v-else-if="route.page === 'settings/core'" />
    <PreferencesView
      v-else-if="route.page === 'settings/preferences'"
      :theme="theme"
      :accent="accent"
      @theme-change="emit('themeChange', $event)"
      @accent-change="emit('accentChange', $event)"
    />
    <TerminalConfigurationView
      v-else-if="route.page === 'settings/preferences/terminal'"
    />
    <TerminalThemePickerView
      v-else-if="route.page === 'settings/preferences/terminal/theme'"
      :scheme="route.scheme"
    />
    <TerminalThemeEditorView
      v-else-if="route.page === 'settings/preferences/terminal/custom'"
      :scheme="route.scheme"
    />
    <ServersView
      v-else-if="route.page === 'settings/servers'"
      :servers-state="serversState"
      @servers-change="emit('serversChange', $event)"
    />
  </main>
</template>
