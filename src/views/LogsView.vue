<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef,
  watch,
  type CSSProperties,
} from "vue";
import { showSnackbar } from "miuix-vue";

import type { LogEntry } from "../api/daemon";
import { pad2 } from "../api/format";
import { isTerminalCode, useStream } from "../api/stream";
import { useApi } from "../app/context";
import { useDesktopHost } from "../app/desktop";
import { showError } from "../app/errorStore";
import { useStreamOutage } from "../app/hooks";
import { useI18n } from "../app/i18n";
import PageHeader from "../components/PageHeader.vue";
import StreamErrorBanner from "../components/StreamErrorBanner.vue";
import {
  AppIcon,
  AppIconButton,
  AppMenu,
  AppMenuItem,
  AppSpinner,
  AppSubMenu,
  EmptyState,
  SearchInput,
} from "../components/ui";
import { LogLevel } from "../gen/daemon/started_service_pb";
import {
  ansiColorCss,
  parseAnsi,
  parseCssColor,
  stripAnsi,
  type Rgb,
} from "../lib/ansi";
import { canShare, shareError, shareFile } from "../lib/sharing";
import styles from "./LogsView.module.css";

const MAX_VISIBLE_LOGS = 1000;

const LEVEL_OPTIONS: { value: LogLevel; label: string }[] = [
  { value: LogLevel.ERROR, label: "Error" },
  { value: LogLevel.WARN, label: "Warn" },
  { value: LogLevel.INFO, label: "Info" },
  { value: LogLevel.DEBUG, label: "Debug" },
  { value: LogLevel.TRACE, label: "Trace" },
];

function resolveBackground(): Rgb {
  if (typeof document === "undefined") {
    return [255, 255, 255];
  }
  const value = getComputedStyle(document.documentElement).getPropertyValue("--card");
  return parseCssColor(value) ?? [255, 255, 255];
}

function logFileName(): string {
  const now = new Date();
  const timestamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}-${pad2(now.getHours())}.${pad2(now.getMinutes())}.${pad2(now.getSeconds())}`;
  return `logs-${timestamp}.txt`;
}

function onShareError(error: unknown): void {
  const reportableError = shareError(error);
  if (reportableError !== null) {
    showError(reportableError);
  }
}

interface TextPiece {
  text: string;
  mark: boolean;
}

interface RenderedSpan {
  style?: CSSProperties;
  pieces: TextPiece[];
}

interface CachedRenderedLine {
  cacheKey: string;
  spans: RenderedSpan[];
}

const lineRenderCache = new WeakMap<LogEntry, CachedRenderedLine>();

function formatLogLine(
  message: string,
  highlight: string,
  background: Rgb,
): RenderedSpan[] {
  const segments = parseAnsi(message);
  const query = highlight.toLowerCase();

  const ranges: [number, number][] = [];
  if (query !== "") {
    const plain = segments.map((segment) => segment.text).join("");
    const lower = plain.toLowerCase();
    let index = lower.indexOf(query);
    while (index !== -1) {
      ranges.push([index, index + query.length]);
      index = lower.indexOf(query, index + query.length);
    }
  }

  const spans: RenderedSpan[] = [];
  let offset = 0;
  for (const segment of segments) {
    const start = offset;
    const end = offset + segment.text.length;
    offset = end;

    let style: CSSProperties | undefined;
    if (segment.style) {
      style = {};
      if (segment.style.color) {
        style.color = ansiColorCss(segment.style.color, background);
      }
      if (segment.style.bold) {
        style.fontWeight = 700;
      }
      if (segment.style.italic) {
        style.fontStyle = "italic";
      }
      if (segment.style.underline) {
        style.textDecoration = "underline";
      }
    }

    const overlapping = ranges.filter(([from, to]) => to > start && from < end);
    const pieces: TextPiece[] = [];
    if (overlapping.length === 0) {
      pieces.push({ text: segment.text, mark: false });
    } else {
      let cursor = 0;
      for (const [from, to] of overlapping) {
        const localFrom = Math.max(0, from - start);
        const localTo = Math.min(segment.text.length, to - start);
        if (localFrom > cursor) {
          pieces.push({ text: segment.text.slice(cursor, localFrom), mark: false });
        }
        pieces.push({ text: segment.text.slice(localFrom, localTo), mark: true });
        cursor = localTo;
      }
      if (cursor < segment.text.length) {
        pieces.push({ text: segment.text.slice(cursor), mark: false });
      }
    }
    spans.push({ style, pieces });
  }
  return spans;
}

function getCachedSpans(
  entry: LogEntry,
  highlight: string,
  background: Rgb,
  cacheKey: string,
): RenderedSpan[] {
  const cached = lineRenderCache.get(entry);
  if (cached !== undefined && cached.cacheKey === cacheKey) {
    return cached.spans;
  }
  const spans = formatLogLine(entry.message, highlight, background);
  lineRenderCache.set(entry, { cacheKey, spans });
  return spans;
}

const api = useApi();
const host = useDesktopHost();
const { t } = useI18n();
const logs = useStream(() => api.value.logs);
const outage = useStreamOutage(
  () => logs.value,
  () => isTerminalCode(logs.value.errorCode),
);

const level = shallowRef<LogLevel | null>(null);
const paused = shallowRef(false);
const frozen = shallowRef<LogEntry[]>([]);
const search = shallowRef("");
const viewRef = useTemplateRef<HTMLDivElement>("logView");
const background = shallowRef<Rgb>(resolveBackground());

let themeObserver: MutationObserver | null = null;
onMounted(() => {
  background.value = resolveBackground();
  themeObserver = new MutationObserver(() => {
    background.value = resolveBackground();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "class"],
  });
});

onBeforeUnmount(() => {
  themeObserver?.disconnect();
  themeObserver = null;
});

const effectiveLevel = computed(
  () => level.value ?? logs.value.data.defaultLevel ?? LogLevel.INFO,
);

function togglePause() {
  if (paused.value) {
    paused.value = false;
  } else {
    frozen.value = logs.value.data.entries;
    paused.value = true;
  }
}

const sourceEntries = computed(() =>
  paused.value ? frozen.value : logs.value.data.entries,
);

const filtered = computed(() => {
  let entries = sourceEntries.value.filter(
    (entry) => entry.level <= effectiveLevel.value,
  );
  const query = search.value.trim().toLowerCase();
  if (query !== "") {
    entries = entries.filter((entry) =>
      stripAnsi(entry.message).toLowerCase().includes(query),
    );
  }
  return entries;
});

const visible = computed(() =>
  filtered.value.length > MAX_VISIBLE_LOGS
    ? filtered.value.slice(filtered.value.length - MAX_VISIBLE_LOGS)
    : filtered.value,
);

const renderedLines = computed(() => {
  const highlight = search.value.trim();
  const bg = background.value;
  const cacheKey = `${highlight}\0${bg[0]},${bg[1]},${bg[2]}`;
  return visible.value.map((entry) => ({
    id: entry.id,
    spans: getCachedSpans(entry, highlight, bg, cacheKey),
  }));
});

const sharingAvailable = computed(() => canShare(host.value));

function logsText(): string {
  return filtered.value.map((entry) => stripAnsi(entry.message)).join("\n");
}

function copyLogs() {
  void Promise.resolve()
    .then(() => navigator.clipboard.writeText(logsText()))
    .then(() => {
      void showSnackbar({
        message: `${t("Copy")} · ${t("Logs")}`,
        duration: "short",
      });
    })
    .catch(showError);
}

function saveLogs() {
  const url = URL.createObjectURL(new Blob([logsText()], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = logFileName();
  anchor.click();
  URL.revokeObjectURL(url);
}

function shareLogs() {
  void shareFile(host.value, logFileName(), logsText(), "text/plain").catch(onShareError);
}

function clearLogs() {
  void api.value.clearLogs().catch(showError);
}

watch(
  [visible, paused],
  () => {
    if (paused.value) {
      return;
    }
    const view = viewRef.value;
    if (view) {
      view.scrollTop = view.scrollHeight;
    }
  },
  { flush: "post" },
);
</script>

<template>
  <div class="page page-full">
    <PageHeader :title="t('Logs')">
      <template #actions>
        <AppIconButton
          :active="paused"
          :title="paused ? t('Resume scrolling') : t('Pause scrolling')"
          @click="togglePause"
        >
          <AppIcon :name="paused ? 'play_arrow' : 'pause'" />
        </AppIconButton>

        <AppMenu>
          <AppSubMenu :label="t('Log Level')" icon="filter_list">
            <AppMenuItem :checked="level === null" @select="level = null">
              {{ t("Default") }}
            </AppMenuItem>
            <AppMenuItem
              v-for="option in LEVEL_OPTIONS"
              :key="option.value"
              :checked="level === option.value"
              @select="level = option.value"
            >
              {{ option.label }}
            </AppMenuItem>
          </AppSubMenu>

          <AppSubMenu :label="t('Save')" icon="save">
            <AppMenuItem icon="content_copy" @select="copyLogs">
              {{ t("To Clipboard") }}
            </AppMenuItem>
            <AppMenuItem icon="save" @select="saveLogs">
              {{ t("To File") }}
            </AppMenuItem>
            <AppMenuItem v-if="sharingAvailable" icon="share" @select="shareLogs">
              {{ t("Share") }}
            </AppMenuItem>
          </AppSubMenu>

          <div class="menu-divider" />

          <AppMenuItem danger icon="delete" @select="clearLogs">
            {{ t("Clear Logs") }}
          </AppMenuItem>
        </AppMenu>
      </template>
    </PageHeader>

    <div class="field">
      <SearchInput v-model="search" />
    </div>

    <StreamErrorBanner :error="outage" />

    <div
      v-if="sourceEntries.length > 0 && outage === null"
      ref="logView"
      :class="styles.logView"
    >
      <span
        v-for="line in renderedLines"
        :key="line.id"
        v-memo="[line.spans]"
        :class="styles.logLine"
      >
        <span
          v-for="(span, spanIdx) in line.spans"
          :key="spanIdx"
          :style="span.style"
        >
          <template v-for="(piece, pieceIdx) in span.pieces" :key="pieceIdx">
            <mark v-if="piece.mark">{{ piece.text }}</mark>
            <template v-else>{{ piece.text }}</template>
          </template>
        </span>
      </span>
    </div>

    <EmptyState v-else-if="outage === null && logs.phase === 'connecting'">
      <AppSpinner />
    </EmptyState>

    <EmptyState v-else-if="outage === null" icon="text_snippet">
      {{ t("Empty logs") }}
    </EmptyState>
  </div>
</template>
