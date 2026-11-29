<script setup lang="ts">
import { computed, ref } from "vue";
import { Code } from "@connectrpc/connect";
import { MiuixCard } from "miuix-vue";

import type { ConnectionRow } from "../api/daemon";
import {
  formatBytes,
  formatClockTime,
  formatDateTime,
  formatDurationMs,
} from "../api/format";
import { useStream } from "../api/stream";
import {
  loadConnectionSortMode,
  loadConnectionStateFilter,
  saveConnectionSortMode,
  saveConnectionStateFilter,
  type ConnectionSortMode,
  type ConnectionStateFilter,
} from "../app/connectionPreferences";
import { useApi, useIsMobile } from "../app/context";
import { showError } from "../app/errorStore";
import { useI18n, type MessageKey } from "../app/i18n";
import PageHeader from "../components/PageHeader.vue";
import StreamStates from "../components/StreamStates.vue";
import {
  AdaptiveSegmented,
  AppButton,
  AppIcon,
  AppMenu,
  AppMenuItem,
  AppMenuLabel,
  AppSelect,
  Badge,
  CopyValue,
  DataLine,
  DetailSection,
  DetailShell,
  SearchInput,
  type SegmentedOption,
  type SelectOption,
} from "../components/ui";
import styles from "./ConnectionsView.module.css";

const STATE_OPTIONS: { value: ConnectionStateFilter; label: MessageKey }[] = [
  { value: "active", label: "Active" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];

const EMPTY_MESSAGES: Record<ConnectionStateFilter, MessageKey> = {
  active: "No active connections",
  closed: "No closed connections",
  all: "No connections",
};

const SORT_OPTIONS: { value: ConnectionSortMode; label: MessageKey }[] = [
  { value: "date", label: "By date" },
  { value: "traffic", label: "By traffic" },
  { value: "trafficTotal", label: "By traffic total" },
];

function plainMatch(row: ConnectionRow, query: string): boolean {
  const connection = row.connection;
  return (
    connection.destination.toLowerCase().includes(query) ||
    connection.domain.toLowerCase().includes(query) ||
    connection.source.toLowerCase().includes(query) ||
    connection.outbound.toLowerCase().includes(query)
  );
}

function matchesSearch(row: ConnectionRow, search: string): boolean {
  const query = search.trim();
  if (query === "") {
    return true;
  }
  const connection = row.connection;
  for (const token of query.split(/\s+/)) {
    const separator = token.indexOf(":");
    let matched: boolean;
    if (separator > 0) {
      const key = token.slice(0, separator).toLowerCase();
      const value = token.slice(separator + 1).toLowerCase();
      switch (key) {
        case "network":
          matched = connection.network.toLowerCase() === value;
          break;
        case "inbound":
          matched = connection.inbound.toLowerCase().includes(value);
          break;
        case "inbound.type":
          matched = connection.inboundType.toLowerCase().includes(value);
          break;
        case "source":
          matched = connection.source.toLowerCase().includes(value);
          break;
        case "destination":
          matched = connection.destination.toLowerCase().includes(value);
          break;
        case "outbound":
          matched = connection.outbound.toLowerCase().includes(value);
          break;
        default:
          matched = plainMatch(row, token.toLowerCase());
          break;
      }
    } else {
      matched = plainMatch(row, token.toLowerCase());
    }
    if (!matched) {
      return false;
    }
  }
  return true;
}

const api = useApi();
const { t, language } = useI18n();
const connections = useStream(() => api.value.connections);
const isMobile = useIsMobile();

const stateFilter = ref<ConnectionStateFilter>(loadConnectionStateFilter());
const sortMode = ref<ConnectionSortMode>(loadConnectionSortMode());
const search = ref("");
const detailId = ref<string | null>(null);

const localizedStateOptions = computed<SegmentedOption[]>(() =>
  STATE_OPTIONS.map((option) => ({
    value: option.value,
    label: t(option.label),
  })),
);

const localizedSortOptions = computed<SelectOption<ConnectionSortMode>[]>(() =>
  SORT_OPTIONS.map((option) => ({
    value: option.value,
    label: t(option.label),
  })),
);

function setStateFilter(next: string) {
  const value = next as ConnectionStateFilter;
  stateFilter.value = value;
  saveConnectionStateFilter(value);
}

function setSortMode(next: ConnectionSortMode) {
  sortMode.value = next;
  saveConnectionSortMode(next);
}

const rows = computed(() => {
  const result: ConnectionRow[] = [];
  for (const row of connections.value.data.rows.values()) {
    if (stateFilter.value === "active" && row.closedAt !== null) {
      continue;
    }
    if (stateFilter.value === "closed" && row.closedAt === null) {
      continue;
    }
    if (!matchesSearch(row, search.value)) {
      continue;
    }
    result.push(row);
  }
  result.sort((left, right) => {
    switch (sortMode.value) {
      case "traffic": {
        const leftRate = left.uplinkRate + left.downlinkRate;
        const rightRate = right.uplinkRate + right.downlinkRate;
        if (rightRate !== leftRate) {
          return rightRate - leftRate;
        }
        break;
      }
      case "trafficTotal": {
        const leftTotal = left.uplinkTotal + left.downlinkTotal;
        const rightTotal = right.uplinkTotal + right.downlinkTotal;
        if (rightTotal !== leftTotal) {
          return rightTotal > leftTotal ? 1 : -1;
        }
        break;
      }
      default:
        break;
    }
    const leftCreated = Number(left.connection.createdAt);
    const rightCreated = Number(right.connection.createdAt);
    return rightCreated - leftCreated;
  });
  return result;
});

const visibleRows = computed(() => rows.value.slice(0, 500));

const emptyMessage = computed(() =>
  t(
    search.value.trim() !== ""
      ? "No matching connections"
      : EMPTY_MESSAGES[stateFilter.value],
  ),
);

const detailRow = computed<ConnectionRow | null>(() =>
  detailId.value !== null
    ? (connections.value.data.rows.get(detailId.value) ?? null)
    : null,
);

const detailActive = computed(() => detailRow.value?.closedAt === null);

const detailChain = computed(() =>
  detailRow.value ? [...detailRow.value.connection.chainList].reverse() : [],
);

function rowChain(row: ConnectionRow): string[] {
  return [...row.connection.chainList].reverse();
}

function closeAllConnections() {
  void api.value.closeAllConnections().catch(showError);
}

function closeDetailConnection() {
  const current = detailRow.value;
  if (!current) {
    return;
  }
  void api.value.closeConnection(current.connection.id).catch(showError);
  detailId.value = null;
}
</script>

<template>
  <div v-if="!(isMobile && detailRow !== null)" class="page">
    <PageHeader :title="t('Connections')">
      <template #actions>
        <AppMenu>
          <AppMenuLabel>{{ t("State") }}</AppMenuLabel>
          <AppMenuItem
            v-for="option in STATE_OPTIONS"
            :key="option.value"
            :checked="stateFilter === option.value"
            @select="setStateFilter(option.value)"
          >
            {{ t(option.label) }}
          </AppMenuItem>
          <div class="menu-divider" />
          <AppMenuLabel>{{ t("Sort By") }}</AppMenuLabel>
          <AppMenuItem
            v-for="option in SORT_OPTIONS"
            :key="option.value"
            :checked="sortMode === option.value"
            @select="setSortMode(option.value)"
          >
            {{ t(option.label) }}
          </AppMenuItem>
          <div class="menu-divider" />
          <AppMenuItem danger icon="close" @select="closeAllConnections">
            {{ t("Close All Connections") }}
          </AppMenuItem>
        </AppMenu>
      </template>
    </PageHeader>

    <div :class="styles.controls">
      <SearchInput v-model="search" />
      <div :class="styles.filterBar">
        <div :class="styles.stateSegmented">
          <AdaptiveSegmented
            :options="localizedStateOptions"
            :model-value="stateFilter"
            @update:model-value="setStateFilter"
          />
        </div>
        <AppSelect
          inline
          :options="localizedSortOptions"
          :model-value="sortMode"
          :aria-label="t('Sort By')"
          @update:model-value="setSortMode"
        />
      </div>
    </div>

    <StreamStates
      :snapshot="connections"
      :loaded="connections.data.loaded"
      :empty="rows.length === 0"
      empty-icon="swap_vert"
      :empty-message="emptyMessage"
    />

    <div
      v-if="connections.errorCode === Code.Unimplemented && connections.phase === 'error'"
      class="hint"
      :class="styles.clashHint"
    >
      {{ t("Connection tracking requires the Clash API to be configured in the running instance.") }}
    </div>

    <div v-if="visibleRows.length > 0" :class="styles.connectionList">
      <MiuixCard
        v-for="row in visibleRows"
        :key="row.connection.id"
        press-feedback="sink"
        show-indication
        :class="styles.connectionCard"
        role="button"
        tabindex="0"
        @click="detailId = row.connection.id"
        @keydown.enter.prevent="detailId = row.connection.id"
        @keydown.space.prevent="detailId = row.connection.id"
      >
        <div :class="styles.connectionRow">
          <div :class="styles.head">
            <Badge>{{ row.connection.network.toUpperCase() }}</Badge>
            <span :class="styles.destination">
              {{ row.connection.domain || row.connection.destination }}
            </span>
            <span :class="styles.spacer" />
            <Badge :tone="row.closedAt === null ? 'good' : 'danger'">
              {{ row.closedAt === null ? t("Active") : t("Closed") }}
            </Badge>
          </div>
          <div :class="styles.columns">
            <template v-if="row.closedAt === null">
              <div>
                <span>↑ {{ formatBytes(row.uplinkRate) }}/s</span>
                <span>↓ {{ formatBytes(row.downlinkRate) }}/s</span>
              </div>
              <div>
                <span>↑ {{ formatBytes(row.uplinkTotal) }}</span>
                <span>↓ {{ formatBytes(row.downlinkTotal) }}</span>
              </div>
            </template>
            <template v-else>
              <div>
                <span>↑ {{ formatBytes(row.uplinkTotal) }}</span>
                <span>↓ {{ formatBytes(row.downlinkTotal) }}</span>
              </div>
              <div>
                <span>{{ formatClockTime(Number(row.connection.createdAt)) }}</span>
                <span>{{ formatDurationMs(row.closedAt - Number(row.connection.createdAt)) }}</span>
              </div>
            </template>
            <div :class="styles.right">
              <span>{{ row.connection.inboundType }}/{{ row.connection.inbound }}</span>
              <span>
                {{
                  row.closedAt === null
                    ? (rowChain(row)[0] ?? row.connection.outbound)
                    : rowChain(row).join(" / ")
                }}
              </span>
            </div>
          </div>
        </div>
      </MiuixCard>
    </div>

    <div v-if="rows.length > 500" class="hint" :class="styles.limitHint">
      {{ t("Showing first {limit} of {count} connections", { limit: 500, count: rows.length }) }}
    </div>
  </div>

  <DetailShell
    v-if="detailRow !== null"
    :open="true"
    :back-label="t('Connections')"
    :title="t('Connection')"
    @close="detailId = null"
  >
    <template #accessory>
      <Badge :tone="detailActive ? 'good' : 'danger'">
        {{ detailActive ? t("Active") : t("Closed") }}
      </Badge>
    </template>

    <div class="hint" :class="styles.detailId">
      <CopyValue :value="detailRow.connection.id" />
    </div>

    <DetailSection :title="t('Traffic')">
      <DataLine
        :label="t('Created at')"
        :value="formatDateTime(Number(detailRow.connection.createdAt), language)"
        mono
      />
      <DataLine
        v-if="detailRow.closedAt !== null"
        :label="t('Closed at')"
        :value="formatDateTime(detailRow.closedAt, language)"
        mono
      />
      <DataLine :label="t('Uplink')" :value="formatBytes(detailRow.uplinkTotal)" mono />
      <DataLine :label="t('Downlink')" :value="formatBytes(detailRow.downlinkTotal)" mono />
    </DetailSection>

    <DetailSection :title="t('Metadata')">
      <DataLine
        v-if="detailRow.connection.inbound"
        :label="t('Inbound')"
        :value="detailRow.connection.inbound"
        mono
      />
      <DataLine
        v-if="detailRow.connection.inboundType"
        :label="t('Inbound type')"
        :value="detailRow.connection.inboundType"
        mono
      />
      <DataLine
        v-if="detailRow.connection.ipVersion > 0"
        :label="t('IP version')"
        :value="`IPv${detailRow.connection.ipVersion}`"
        mono
      />
      <DataLine
        v-if="detailRow.connection.network"
        :label="t('Network')"
        :value="detailRow.connection.network.toUpperCase()"
        mono
      />
      <DataLine
        v-if="detailRow.connection.source"
        :label="t('Source')"
        mono
      >
        <CopyValue :value="detailRow.connection.source" />
      </DataLine>
      <DataLine
        v-if="detailRow.connection.destination"
        :label="t('Destination')"
        mono
      >
        <CopyValue :value="detailRow.connection.destination" />
      </DataLine>
      <DataLine
        v-if="detailRow.connection.domain"
        :label="t('Domain')"
        mono
      >
        <CopyValue :value="detailRow.connection.domain" />
      </DataLine>
      <DataLine
        v-if="detailRow.connection.protocol"
        :label="t('Protocol')"
        :value="detailRow.connection.protocol"
        mono
      />
      <DataLine
        v-if="detailRow.connection.user"
        :label="t('User')"
        :value="detailRow.connection.user"
        mono
      />
      <DataLine
        v-if="detailRow.connection.fromOutbound"
        :label="t('From outbound')"
        :value="detailRow.connection.fromOutbound"
        mono
      />
      <DataLine
        v-if="detailRow.connection.rule"
        :label="t('Match rule')"
        :value="detailRow.connection.rule"
        mono
      />
      <DataLine
        v-if="detailRow.connection.outbound"
        :label="t('Outbound')"
        :value="detailRow.connection.outbound"
        mono
      />
      <DataLine
        v-if="detailRow.connection.outboundType"
        :label="t('Outbound type')"
        :value="detailRow.connection.outboundType"
        mono
      />
      <DataLine
        v-if="detailChain.length > 1"
        :label="t('Chain')"
        :value="detailChain.join(' / ')"
        mono
      />
    </DetailSection>

    <DetailSection v-if="detailRow.connection.processInfo" :title="t('Process')">
      <DataLine
        :label="t('Process')"
        :value="`${detailRow.connection.processInfo.processPath} (${detailRow.connection.processInfo.processId})`"
        mono
      />
      <DataLine
        v-if="detailRow.connection.processInfo.userName"
        :label="t('User')"
        :value="detailRow.connection.processInfo.userName"
        mono
      />
    </DetailSection>

    <template v-if="detailActive">
      <hr :class="styles.divider" />
      <div class="row-actions">
        <AppButton variant="danger" @click="closeDetailConnection">
          <AppIcon name="close" :size="14" />
          {{ t("Close connection") }}
        </AppButton>
      </div>
    </template>
  </DetailShell>
</template>
