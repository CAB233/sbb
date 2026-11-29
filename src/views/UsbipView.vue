<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef } from "vue";
import {
  MiuixArrowPreference,
  MiuixBasicComponent,
  MiuixCard,
  MiuixDivider,
  MiuixSmallTitle,
} from "miuix-vue";

import { type DelayTone } from "../api/format";
import { useStream } from "../api/stream";
import { useApi, useIsMobile, useNavigationGuard } from "../app/context";
import { showError } from "../app/errorStore";
import { useI18n, type MessageKey, type Translate } from "../app/i18n";
import StreamStates from "../components/StreamStates.vue";
import ToolsPageHeader from "../components/ToolsPageHeader.vue";
import {
  AppButton,
  AppDialog,
  AppIcon,
  AppIconButton,
  AppMenu,
  AppMenuItem,
  AppMenuLabel,
  AppSpinner,
  DataLine,
  DetailSection,
  DetailShell,
  EmptyState,
  StateDot,
} from "../components/ui";
import {
  USBBackend,
  USBDeviceState,
  type USBDeviceDescriptor,
  type USBIPServerStatus,
} from "../gen/daemon/started_service_pb";
import { bcdToVersion, usbClassTriplet, usbSpeedLabel } from "../lib/usbInfo";
import {
  useUsbipProvider,
  type PermittedDevice,
  type ProvidedDevice,
  type ProvidedDeviceState,
  type UsbipProvider,
} from "../lib/usbipProvider";
import { formatVidPid } from "../lib/webusb";
import styles from "./UsbipView.module.css";

interface DeviceRow {
  key: string;
  name: string;
  vidPid?: string;
  busId?: string;
  backend?: string;
  state?: { label: string; tone: DelayTone };
  error?: string;
  descriptor?: USBDeviceDescriptor;
  onDetach?: () => void;
}

const PROVIDED_STATE: Record<ProvidedDeviceState, { tone: DelayTone; key: MessageKey }> = {
  attaching: { tone: "medium", key: "Attaching..." },
  ready: { tone: "good", key: "Ready" },
  error: { tone: "bad", key: "Error" },
};

const SERVER_STATE: Partial<Record<USBDeviceState, { tone: DelayTone; key: MessageKey }>> = {
  [USBDeviceState.USB_DEVICE_STATE_IDLE]: { tone: "good", key: "Idle" },
  [USBDeviceState.USB_DEVICE_STATE_ATTACHED]: { tone: "medium", key: "Attached" },
  [USBDeviceState.USB_DEVICE_STATE_UNAVAILABLE]: { tone: "bad", key: "Unavailable" },
};

const BACKEND_LABEL: Partial<Record<USBBackend, string>> = {
  [USBBackend.USB_BACKEND_LINUX_SYSFS]: "linux-sysfs",
  [USBBackend.USB_BACKEND_DYNAMIC]: "dynamic",
  [USBBackend.USB_BACKEND_DARWIN_IOKIT]: "darwin-iokit",
  [USBBackend.USB_BACKEND_WINDOWS_VBOXUSB]: "windows-vboxusb",
};

function mergeDeviceRows(
  server: USBIPServerStatus,
  provider: UsbipProvider,
  t: Translate,
): DeviceRow[] {
  const providedByBusId = new Map<string, ProvidedDevice>();
  for (const device of provider.devices.value) {
    if (device.state === "ready" && device.busId) {
      providedByBusId.set(device.busId, device);
    }
  }
  const matched = new Set<string>();
  const detachedBusIds = new Set(provider.detachedBusIds.value);

  const rows: DeviceRow[] = [];
  for (const device of server.devices) {
    const descriptor = device.descriptor;
    const provided = device.busId ? providedByBusId.get(device.busId) : undefined;
    if (!provided && detachedBusIds.has(device.busId)) {
      continue;
    }
    if (provided) {
      matched.add(provided.deviceId);
    }
    const state = SERVER_STATE[device.state];
    rows.push({
      key: device.stableId || device.busId,
      name:
        descriptor?.product ||
        (descriptor ? formatVidPid(descriptor.vendorId, descriptor.productId) : device.busId),
      vidPid: descriptor ? formatVidPid(descriptor.vendorId, descriptor.productId) : undefined,
      busId: device.busId,
      backend: BACKEND_LABEL[device.backend],
      state: state && { label: t(state.key), tone: state.tone },
      descriptor,
      onDetach: provided ? () => provider.detach(provided.deviceId) : undefined,
    });
  }

  for (const device of provider.devices.value) {
    if (matched.has(device.deviceId)) {
      continue;
    }
    rows.push({
      key: `provided-${device.deviceId}`,
      name: device.label,
      vidPid: formatVidPid(device.vendorId, device.productId),
      busId: device.state === "ready" ? device.busId : undefined,
      state: {
        label: t(PROVIDED_STATE[device.state].key),
        tone: PROVIDED_STATE[device.state].tone,
      },
      error: device.state === "error" ? device.error : undefined,
      onDetach: () => provider.detach(device.deviceId),
    });
  }

  return rows;
}

defineOptions({ inheritAttrs: false });

const { tag } = defineProps<{
  tag: string;
}>();

const api = useApi();
const { t } = useI18n();
const isMobile = useIsMobile();
const usbip = useStream(() => api.value.usbip);
const provider = useUsbipProvider(api, () => tag);
const providerEndError = provider.endError;

const pendingLeave = shallowRef<(() => void) | null>(null);
const leaveDialogOpen = computed({
  get: () => pendingLeave.value !== null,
  set: (value: boolean) => {
    if (!value) {
      pendingLeave.value = null;
    }
  },
});

const detailKey = shallowRef<string | null>(null);
const permitted = shallowRef<PermittedDevice[] | null>(null);
let permittedRequestToken = 0;
let disposed = false;

onBeforeUnmount(() => {
  disposed = true;
});

const sharing = computed(
  () =>
    provider.devices.value.some((device) => device.state !== "error") ||
    provider.reconnectPending.value,
);

useNavigationGuard(sharing, (proceed) => {
  pendingLeave.value = proceed;
});

const server = computed(() =>
  usbip.value.data.servers.find((entry) => entry.serverTag === tag),
);
const pageTitle = computed(() =>
  usbip.value.data.servers.length > 1 && tag
    ? t("USB/IP: {tag}", { tag })
    : t("USB/IP"),
);

const rows = computed(() => (server.value ? mergeDeviceRows(server.value, provider, t) : []));
const selected = computed(() =>
  detailKey.value !== null
    ? (rows.value.find((row) => row.key === detailKey.value && row.descriptor) ?? null)
    : null,
);

const selectedSpeed = computed(() =>
  selected.value?.descriptor ? usbSpeedLabel(selected.value.descriptor.speed) : undefined,
);

const selectedInterfaces = computed(() => {
  const descriptor = selected.value?.descriptor;
  if (!descriptor) {
    return [];
  }
  const counts = new Map<string, number>();
  return descriptor.interfaces.map((iface, index) => {
    const identity = `${iface.interfaceClass}:${iface.interfaceSubClass}:${iface.interfaceProtocol}`;
    const occurrence = counts.get(identity) ?? 0;
    counts.set(identity, occurrence + 1);
    return {
      key: `${identity}:${occurrence}`,
      number: index + 1,
      triplet: usbClassTriplet(
        iface.interfaceClass,
        iface.interfaceSubClass,
        iface.interfaceProtocol,
      ),
    };
  });
});

function handleAddMenuClick(isOpen: boolean, toggle: () => void) {
  if (!isOpen) {
    const token = ++permittedRequestToken;
    permitted.value = null;
    void provider.listPermitted().then(
      (list) => {
        if (!disposed && token === permittedRequestToken) {
          permitted.value = list;
        }
      },
      () => {
        if (!disposed && token === permittedRequestToken) {
          permitted.value = [];
        }
      },
    );
  }
  toggle();
}

function attachPermitted(device: USBDevice) {
  void provider.attachPermitted(device).catch(showError);
}

function connectNew() {
  void provider.connectNew().catch(showError);
}

const leaveDialogTitle = computed(() => t("Stop sharing devices?"));
const leaveDialogSummary = computed(() =>
  t("Leaving this screen stops sharing the USB devices you're providing."),
);

function confirmLeave() {
  const proceed = pendingLeave.value;
  pendingLeave.value = null;
  proceed?.();
}
</script>

<template>
  <div v-if="!(isMobile && selected)" class="page">
    <ToolsPageHeader :title="pageTitle">
      <template v-if="server && provider.available" #actions>
        <AppMenu align="end">
          <template #trigger="{ open, toggle }">
            <AppIconButton
              :active="open"
              :title="t('Connect USB device')"
              :aria-label="t('Connect USB device')"
              aria-haspopup="menu"
              :aria-expanded="open"
              @click="handleAddMenuClick(open, toggle)"
            >
              <AppIcon name="add" :size="18" />
            </AppIconButton>
          </template>
          <div :class="styles.usbipAddMenu">
            <div v-if="permitted === null" :class="styles.usbipAddLoading">
              <AppSpinner />
            </div>
            <template v-else>
              <AppMenuLabel v-if="permitted.length > 0">
                {{ t("Authorized devices") }}
              </AppMenuLabel>
              <AppMenuItem
                v-for="entry in permitted"
                :key="entry.key"
                :icon="entry.attached ? 'check' : undefined"
                :disabled="entry.attached"
                @select="attachPermitted(entry.device)"
              >
                <span :class="styles.usbipAddLabel">{{ entry.label }}</span>
                <span :class="styles.usbipAddVidpid">{{ entry.vidPid }}</span>
              </AppMenuItem>
              <div v-if="permitted.length > 0" class="menu-divider" />
              <AppMenuItem icon="add" @select="connectNew">
                {{ t("Other device…") }}
              </AppMenuItem>
            </template>
          </div>
        </AppMenu>
      </template>
    </ToolsPageHeader>

    <StreamStates
      :snapshot="usbip"
      :loaded="usbip.data.loaded"
      :empty="!server"
      empty-icon="usb"
      :empty-message="t('No usbip-server found')"
    />

    <div v-if="server" class="settings-stack">
      <section class="miuix-section">
        <MiuixSmallTitle :text="t('Devices')" />
        <div v-if="providerEndError" class="banner error">
          <AppIcon name="warning_amber" />
          <div>{{ providerEndError }}</div>
        </div>
        <MiuixCard>
          <EmptyState v-if="rows.length === 0" icon="usb">
            {{
              provider.available
                ? t("Pick a USB device to share it through this usbip-server.")
                : t("No devices shared yet.")
            }}
          </EmptyState>
          <template v-else>
            <template v-for="(row, index) in rows" :key="row.key">
              <MiuixDivider v-if="index > 0" />
              <MiuixArrowPreference
                v-if="row.descriptor"
                :title="row.name"
                :summary="row.error"
                :class="row.error && styles.errorRow"
                @click="detailKey = row.key"
              >
                <template #start>
                  <StateDot :tone="row.state?.tone" :class="styles.deviceDot" />
                </template>
                <template #end>
                  <span v-if="row.state" :class="styles.usbipSubtitle">{{ row.state.label }}</span>
                  <AppIconButton
                    v-if="row.onDetach"
                    danger
                    :class="styles.usbipDetach"
                    :title="t('Detach')"
                    :aria-label="t('Detach')"
                    @pointerdown.stop
                    @click.stop="row.onDetach()"
                  >
                    <AppIcon name="usb_off" :size="18" />
                  </AppIconButton>
                </template>
              </MiuixArrowPreference>
              <MiuixBasicComponent
                v-else
                :title="row.name"
                :summary="row.error"
                :summary-color="row.error ? 'var(--danger)' : undefined"
                :clickable="false"
              >
                <template #start>
                  <StateDot :tone="row.state?.tone" :class="styles.deviceDot" />
                </template>
                <template #end>
                  <span v-if="row.state" :class="styles.usbipSubtitle">{{ row.state.label }}</span>
                  <AppIconButton
                    v-if="row.onDetach"
                    danger
                    :class="styles.usbipDetach"
                    :title="t('Detach')"
                    :aria-label="t('Detach')"
                    @pointerdown.stop
                    @click.stop="row.onDetach()"
                  >
                    <AppIcon name="usb_off" :size="18" />
                  </AppIconButton>
                </template>
              </MiuixBasicComponent>
            </template>
          </template>
        </MiuixCard>
        <div v-if="!provider.available" :class="['hint', styles.unavailableHint]">
          {{
            provider.reason === "insecure"
              ? t("WebUSB requires a secure context. Open the dashboard via localhost or over HTTPS.")
              : t(
                  "To provide devices, use a Chromium-based browser with the sing-box dashboard, or the sing-box graphical client on macOS or Android.",
                )
          }}
        </div>
      </section>
    </div>
  </div>

  <DetailShell
    :open="selected !== null"
    :back-label="t('USB/IP')"
    :title="selected?.name ?? ''"
    @close="detailKey = null"
  >
    <template v-if="selected?.descriptor">
      <DetailSection :title="t('Identity')">
        <DataLine
          v-if="selected.descriptor.product"
          :label="t('Product')"
          :value="selected.descriptor.product"
        />
        <DataLine v-if="selected.vidPid" label="VID:PID" :value="selected.vidPid" mono />
        <DataLine
          v-if="selected.descriptor.serial"
          :label="t('Serial number')"
          :value="selected.descriptor.serial"
          mono
        />
        <DataLine
          v-if="selected.descriptor.bcdDevice > 0"
          :label="t('Version')"
          :value="bcdToVersion(selected.descriptor.bcdDevice)"
          mono
        />
      </DetailSection>
      <DetailSection :title="t('Connection')">
        <DataLine v-if="selected.busId" :label="t('Bus ID')" :value="selected.busId" mono />
        <DataLine v-if="selected.backend" :label="t('Backend')" :value="selected.backend" mono />
        <DataLine v-if="selectedSpeed" :label="t('Speed')" :value="selectedSpeed" />
        <DataLine
          v-if="selected.descriptor.busNum > 0 || selected.descriptor.devNum > 0"
          :label="t('Bus / Device')"
          :value="`${selected.descriptor.busNum} · ${selected.descriptor.devNum}`"
          mono
        />
      </DetailSection>
      <DetailSection :title="t('Class & Interfaces')">
        <DataLine
          :label="t('Device class')"
          :value="
            selected.descriptor.deviceClass === 0
              ? t('Defined at interface level')
              : usbClassTriplet(
                  selected.descriptor.deviceClass,
                  selected.descriptor.deviceSubClass,
                  selected.descriptor.deviceProtocol,
                )
          "
          :mono="selected.descriptor.deviceClass !== 0"
        />
        <DataLine
          v-if="selected.descriptor.numConfigurations > 0"
          :label="t('Configurations')"
          :value="
            selected.descriptor.configurationValue > 0
              ? t('{n} (active #{active})', {
                  n: selected.descriptor.numConfigurations,
                  active: selected.descriptor.configurationValue,
                })
              : String(selected.descriptor.numConfigurations)
          "
          mono
        />
        <DataLine
          v-for="iface in selectedInterfaces"
          :key="iface.key"
          :label="t('Interface {n}', { n: iface.number })"
          :value="iface.triplet"
          mono
        />
      </DetailSection>
    </template>
  </DetailShell>

  <AppDialog
    v-model="leaveDialogOpen"
    :title="leaveDialogTitle"
    :summary="leaveDialogSummary"
  >
    <div class="row-actions dialog-actions">
      <AppButton @click="pendingLeave = null">{{ t("Cancel") }}</AppButton>
      <AppButton variant="primary" @click="confirmLeave">{{ t("Leave") }}</AppButton>
    </div>
  </AppDialog>
</template>
