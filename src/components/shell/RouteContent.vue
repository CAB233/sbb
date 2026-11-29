<script setup lang="ts">
import type { ServersState } from "../../api/config";
import type { AccentPreference, ThemePreference } from "../../app/context";
import type { Route } from "../../app/router";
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

defineProps<{
  route: Route;
  theme: ThemePreference;
  accent: AccentPreference;
  serversState: ServersState;
}>();

const emit = defineEmits<{
  themeChange: [theme: ThemePreference];
  accentChange: [accent: AccentPreference];
  serversChange: [state: ServersState];
}>();
</script>

<template>
  <main :class="styles.content">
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
