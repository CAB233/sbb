<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, shallowRef, watch, watchEffect } from "vue";
import { MiuixCard, MiuixProgressIndicator, MiuixSmallTitle } from "miuix-vue";

import type { DaemonApi } from "../../api/daemon";
import { formatBytes, formatRelativeTime } from "../../api/format";
import { isTerminalCode, StreamStore, type StreamSnapshot } from "../../api/stream";
import { navigate, useApi, useNow } from "../../app/context";
import {
  useDesktopHost,
  useLocalDesktopHost,
  type DesktopTaildropDownloadAction,
} from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import PageHeader from "../../components/PageHeader.vue";
import {
  AppButton,
  AppDialog,
  AppIcon,
  AppIconButton,
  AppMenu,
  AppMenuItem,
  AppSpinner,
  EmptyState,
} from "../../components/ui";
import type { TaildropFile, TaildropReceivingFile } from "../../gen/daemon/started_service_pb";
import { canShareFiles, shareError, shareFile } from "../../lib/sharing";
import { dismissTaildropSend, useTaildropSendSessions } from "../../lib/taildropSend";
import styles from "../TaildropView.module.css";

const OBJECT_URL_LIFETIME = 60_000;
const BLOB_FLUSH_THRESHOLD = 8 * 1024 * 1024;

const MEDIA_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  pdf: "application/pdf",
  txt: "text/plain",
  log: "text/plain",
  json: "application/json",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
};

function mediaType(name: string): string {
  const dot = name.lastIndexOf(".");
  const known = dot >= 0 ? MEDIA_TYPES[name.slice(dot + 1).toLowerCase()] : undefined;
  return known ?? "application/octet-stream";
}

function clampProgress(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

function onShareError(error: unknown): void {
  const reportableError = shareError(error);
  if (reportableError !== null) {
    showError(reportableError);
  }
}

async function receiveTaildropFile(
  api: DaemonApi,
  endpointTag: string,
  name: string,
  type: string,
  signal: AbortSignal,
  onProgress: (transferred: number, size: number) => void,
): Promise<Blob> {
  let content = new Blob([], { type });
  let pending: BlobPart[] = [];
  let pendingBytes = 0;
  let transferred = 0;
  let size = -1;
  const flush = () => {
    if (pendingBytes === 0) {
      return;
    }
    content = new Blob([content, ...pending], { type });
    pending = [];
    pendingBytes = 0;
  };
  for await (const chunk of api.client.downloadTaildropFile({ endpointTag, name }, { signal })) {
    if (size < 0) {
      size = Number(chunk.size);
    }
    if (chunk.data.length === 0) {
      continue;
    }
    pending.push(new Uint8Array(chunk.data).buffer);
    pendingBytes += chunk.data.length;
    transferred += chunk.data.length;
    onProgress(transferred, size);
    if (pendingBytes >= BLOB_FLUSH_THRESHOLD) {
      flush();
    }
  }
  flush();
  if (transferred !== size) {
    throw new Error(`incomplete download: ${transferred} of ${size} bytes`);
  }
  return content;
}

function saveInBrowser(name: string, content: Blob) {
  const url = URL.createObjectURL(content);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function openInBrowser(content: Blob) {
  const url = URL.createObjectURL(content);
  window.open(url, "_blank", "noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_LIFETIME);
}

interface TaildropInboxData {
  files: TaildropFile[];
  receiving: TaildropReceivingFile[];
  loaded: boolean;
}

interface FileDownloadUiState {
  busy: boolean;
  progress: { transferred: number; size: number } | null;
}

interface FileDownloadHandle {
  downloadID: number;
  abort: AbortController | null;
}

let downloadSequence = 0;

const { tag } = defineProps<{
  tag: string;
}>();

const api = useApi();
const host = useDesktopHost();
const localHost = useLocalDesktopHost();
const { t, language } = useI18n();
const now = useNow(30_000);

const inbox = shallowRef<StreamSnapshot<TaildropInboxData>>({
  phase: "connecting",
  data: { files: [], receiving: [], loaded: false },
});

let entered = false;

watch(
  () => [api.value, tag] as const,
  ([currentApi, currentTag], _prev, onCleanup) => {
    entered = false;
    const store = new StreamStore<TaildropInboxData>(
      () => ({ files: [], receiving: [], loaded: false }),
      async ({ signal, update }) => {
        for await (const message of currentApi.client.subscribeTaildropInbox(
          { endpointTag: currentTag },
          { signal },
        )) {
          update(() => ({
            files: message.files,
            receiving: message.receiving,
            loaded: true,
          }));
        }
      },
    );
    inbox.value = store.getSnapshot();
    const unsubscribe = store.subscribe(() => {
      inbox.value = store.getSnapshot();
    });
    onCleanup(unsubscribe);
  },
  { immediate: true },
);

const sending = useTaildropSendSessions(api, () => tag);
const endpointPath = computed(() => `tools/tailscale/${encodeURIComponent(tag)}`);
const empty = computed(
  () =>
    sending.value.length === 0 &&
    inbox.value.data.files.length === 0 &&
    inbox.value.data.receiving.length === 0,
);

watchEffect(() => {
  if (entered || !inbox.value.data.loaded || empty.value) {
    return;
  }
  entered = true;
  void api.value.client.markTaildropInboxRead({ endpointTag: tag }).catch(showError);
});

watchEffect(() => {
  if (!inbox.value.data.loaded || !empty.value) {
    return;
  }
  navigate(endpointPath.value);
});

const terminalError = computed(() =>
  inbox.value.phase === "error" && isTerminalCode(inbox.value.errorCode)
    ? (inbox.value.error ?? "")
    : null,
);

watch(
  terminalError,
  (err) => {
    if (err === null) {
      return;
    }
    showError(err);
    navigate(endpointPath.value);
  },
  { immediate: true },
);

watch(
  sending,
  (sessions) => {
    for (const session of sessions) {
      if (session.error !== "") {
        showError(session.error);
        dismissTaildropSend(session.id);
      }
    }
  },
  { immediate: true },
);

const downloads = reactive<Record<string, FileDownloadUiState>>({});
const downloadHandles = new Map<string, FileDownloadHandle>();

watchEffect((onCleanup) => {
  const local = localHost.value;
  if (local === null) {
    return;
  }
  const unsubscribe = local.taildrop.onDownloadProgress((event) => {
    for (const [name, handle] of downloadHandles) {
      if (handle.downloadID === event.downloadID) {
        const ui = downloads[name];
        if (ui) {
          ui.progress = { transferred: event.transferred, size: event.size };
        }
      }
    }
  });
  onCleanup(unsubscribe);
});

onBeforeUnmount(() => {
  for (const handle of downloadHandles.values()) {
    handle.abort?.abort();
  }
  downloadHandles.clear();
});

function ensureDownloadUi(name: string): FileDownloadUiState {
  if (!downloads[name]) {
    downloads[name] = { busy: false, progress: null };
  }
  return downloads[name];
}

function downloadFile(name: string, action: DesktopTaildropDownloadAction) {
  const ui = ensureDownloadUi(name);
  if (ui.busy) {
    return;
  }
  ui.busy = true;
  ui.progress = null;
  const settle = () => {
    ui.busy = false;
    ui.progress = null;
    downloadHandles.delete(name);
  };
  const currentLocalHost = localHost.value;
  if (currentLocalHost !== null) {
    downloadSequence += 1;
    const downloadID = downloadSequence;
    downloadHandles.set(name, { downloadID, abort: null });
    void currentLocalHost.taildrop
      .download({
        downloadID,
        endpointTag: tag,
        name,
        action,
      })
      .catch(action === "share" ? onShareError : showError)
      .finally(settle);
    return;
  }
  const controller = new AbortController();
  downloadHandles.set(name, { downloadID: 0, abort: controller });
  const type = action === "open" ? mediaType(name) : "application/octet-stream";
  const currentHost = host.value;
  void receiveTaildropFile(
    api.value,
    tag,
    name,
    type,
    controller.signal,
    (transferred, size) => {
      ui.progress = { transferred, size };
    },
  )
    .then(async (content) => {
      if (action === "save") {
        saveInBrowser(name, content);
        return;
      }
      if (action === "open") {
        openInBrowser(content);
        return;
      }
      await shareFile(currentHost, name, content, type).catch(onShareError);
    })
    .catch((error: unknown) => {
      if (!controller.signal.aborted) {
        showError(error);
      }
    })
    .finally(settle);
}

const primaryAction = computed<DesktopTaildropDownloadAction>(() =>
  localHost.value !== null || host.value === null ? "open" : "save",
);

const deleteDialogOpen = shallowRef(false);
const deletingFileName = shallowRef("");

function requestDeleteFile(name: string) {
  deletingFileName.value = name;
  deleteDialogOpen.value = true;
}

function confirmDeleteFile() {
  const name = deletingFileName.value;
  deleteDialogOpen.value = false;
  if (name === "") {
    return;
  }
  void api.value.client
    .deleteTaildropFile({ endpointTag: tag, name })
    .catch(showError);
}

function deleteAll() {
  for (const file of inbox.value.data.files) {
    void api.value.client
      .deleteTaildropFile({ endpointTag: tag, name: file.name })
      .catch(showError);
  }
}

function cancelReceiving(file: TaildropReceivingFile) {
  void api.value.client
    .cancelTaildropReceiving({
      endpointTag: tag,
      senderID: file.senderID,
      name: file.name,
    })
    .catch(showError);
}

function transferMeta(transferred: number, size: number, peer: string, finished = false): string {
  const sizeText =
    size < 0
      ? formatBytes(transferred)
      : finished && transferred >= size
        ? formatBytes(size)
        : `${formatBytes(transferred)} / ${formatBytes(size)}`;
  return [sizeText, peer].filter((part) => part !== "").join(" · ");
}

function inboxFileMeta(file: TaildropFile): string {
  return [
    formatBytes(file.size),
    file.senderName !== "" ? t("From {name}", { name: file.senderName }) : "",
    file.modifiedAt > 0n
      ? formatRelativeTime(Number(file.modifiedAt) * 1000, now.value, language.value)
      : "",
  ]
    .filter((part) => part !== "")
    .join(" · ");
}

const back = computed(() => ({
  label: "Tailscale",
  onClick: () => navigate(endpointPath.value),
}));
</script>

<template>
  <div class="page">
    <PageHeader title="Taildrop" :back="back">
      <template v-if="inbox.data.files.length > 0" #actions>
        <AppMenu>
          <AppMenuItem danger icon="delete" @select="deleteAll">
            {{ t("Delete All") }}
          </AppMenuItem>
        </AppMenu>
      </template>
    </PageHeader>

    <EmptyState v-if="!inbox.data.loaded">
      <AppSpinner />
    </EmptyState>

    <div class="settings-stack">
      <section v-if="sending.length > 0" class="miuix-section">
        <MiuixSmallTitle :text="t('Send')" />
        <MiuixCard :class="styles.fileList">
          <template v-for="session in sending" :key="session.id">
            <div
              v-for="(file, index) in session.files"
              :key="`${session.id}:${index}`"
              :class="styles.transferItem"
            >
              <div :class="styles.transferHead">
                <div :class="styles.transferMain">
                  <span :class="styles.fileName">{{ file.name }}</span>
                  <span :class="styles.fileMeta">
                    {{
                      transferMeta(
                        file.completed ? file.size : file.sentBytes,
                        file.size,
                        t("To {name}", { name: session.peerName }),
                        session.finished,
                      )
                    }}
                  </span>
                </div>
                <AppIconButton
                  :class="styles.fileAction"
                  :danger="!session.finished"
                  :title="session.finished ? t('Close') : t('Cancel')"
                  @click="dismissTaildropSend(session.id)"
                >
                  <AppIcon name="close" />
                </AppIconButton>
              </div>
              <MiuixProgressIndicator
                v-if="!session.finished && file.size > 0"
                :class="styles.progressBar"
                type="linear"
                :size="4"
                :progress="clampProgress((file.completed ? file.size : file.sentBytes) / file.size)"
              />
            </div>
          </template>
        </MiuixCard>
      </section>

      <section v-if="inbox.data.receiving.length > 0" class="miuix-section">
        <MiuixSmallTitle :text="t('Receive')" />
        <MiuixCard :class="styles.fileList">
          <div
            v-for="file in inbox.data.receiving"
            :key="`${file.senderID}:${file.name}`"
            :class="styles.transferItem"
          >
            <div :class="styles.transferHead">
              <div :class="styles.transferMain">
                <span :class="styles.fileName">{{ file.name }}</span>
                <span :class="styles.fileMeta">
                  {{
                    transferMeta(
                      Number(file.receivedBytes),
                      Number(file.size),
                      file.senderName !== "" ? t("From {name}", { name: file.senderName }) : "",
                    )
                  }}
                </span>
              </div>
              <AppIconButton
                :class="styles.fileAction"
                danger
                :title="t('Cancel')"
                @click="cancelReceiving(file)"
              >
                <AppIcon name="close" />
              </AppIconButton>
            </div>
            <MiuixProgressIndicator
              v-if="Number(file.size) > 0"
              :class="styles.progressBar"
              type="linear"
              :size="4"
              :progress="clampProgress(Number(file.receivedBytes) / Number(file.size))"
            />
          </div>
        </MiuixCard>
      </section>

      <section v-if="inbox.data.files.length > 0" class="miuix-section">
        <MiuixSmallTitle :text="t('Files')" />
        <MiuixCard :class="styles.fileList">
          <div v-for="file in inbox.data.files" :key="file.name" :class="styles.fileItem">
            <button
              type="button"
              :class="styles.fileMain"
              @click="downloadFile(file.name, primaryAction)"
            >
              <span :class="styles.fileName">{{ file.name }}</span>
              <span :class="styles.fileMeta">{{ inboxFileMeta(file) }}</span>
              <MiuixProgressIndicator
                v-if="downloads[file.name]?.progress && downloads[file.name].progress!.size > 0"
                :class="styles.progressBar"
                type="linear"
                :size="4"
                :progress="
                  clampProgress(
                    downloads[file.name].progress!.transferred /
                      downloads[file.name].progress!.size,
                  )
                "
              />
            </button>
            <div v-if="downloads[file.name]?.busy" :class="styles.fileBusy">
              <AppSpinner />
            </div>
            <AppMenu :class="styles.fileMenu" icon="more_horiz">
              <AppMenuItem icon="download" @select="downloadFile(file.name, 'save')">
                {{ t("Save") }}
              </AppMenuItem>
              <AppMenuItem
                v-if="canShareFiles(host)"
                icon="share"
                @select="downloadFile(file.name, 'share')"
              >
                {{ t("Share") }}
              </AppMenuItem>
              <AppMenuItem danger icon="delete" @select="requestDeleteFile(file.name)">
                {{ t("Delete") }}
              </AppMenuItem>
            </AppMenu>
          </div>
        </MiuixCard>
      </section>
    </div>

    <AppDialog v-model="deleteDialogOpen" :title="t('Delete')">
      <div class="dialog-message">{{ t("Delete this received file?") }}</div>
      <div :class="styles.deleteFileName">{{ deletingFileName }}</div>
      <div class="row-actions dialog-actions">
        <AppButton @click="deleteDialogOpen = false">{{ t("Cancel") }}</AppButton>
        <AppButton variant="danger" @click="confirmDeleteFile">{{ t("Delete") }}</AppButton>
      </div>
    </AppDialog>
  </div>
</template>
