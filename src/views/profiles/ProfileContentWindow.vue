<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  ref,
  shallowRef,
  watchEffect,
} from "vue";

import { describeError } from "../../api/stream";
import type { DesktopHost } from "../../app/desktop";
import { showError } from "../../app/errorStore";
import { useI18n } from "../../app/i18n";
import DesktopToolbar from "../../components/DesktopToolbar.vue";
import type { JsonEditorHandle, JsonEditorSchema } from "../../components/jsonEditorTypes";
import { AppButton, AppDialog, AppIcon, AppIconButton } from "../../components/ui";
import { createCheckScheduler } from "../../lib/checkScheduler";
import styles from "../ProfileViews.module.css";

const JsonEditor = defineAsyncComponent(() => import("../../components/JsonEditor.vue"));

const EDITOR_SYMBOLS = ['"', ":", ",", "{", "}", "[", "]", "true", "false"] as const;

const props = withDefaults(
  defineProps<{
    host: DesktopHost;
    profileId: string;
    readOnly?: boolean;
  }>(),
  {
    readOnly: false,
  },
);

const { t } = useI18n();

const content = ref<string | null>(null);
const savedContent = ref<string | null>(null);
const editorLoadKey = ref(0);
const checkError = ref<string | null>(null);
const canUndo = ref(false);
const canRedo = ref(false);
const confirmingClose = ref(false);
const busy = ref(false);
const schema = shallowRef<JsonEditorSchema | null>(null);

let contentValue: string | null = null;
let savedContentValue: string | null = null;
let allowUnload = false;

const editorRef = ref<JsonEditorHandle | null>(null);

const checkScheduler = createCheckScheduler({
  delayMs: 1000,
  isBlocked: () => editorRef.value?.isCompletionActive() ?? false,
  run: () => {
    const value = contentValue;
    if (value === null || value.trim() === "") {
      return;
    }
    props.host.configuration.check(value).then(
      () => {
        checkError.value = null;
      },
      (error: unknown) => {
        checkError.value = describeError(error).message;
      },
    );
  },
});

function closeWindow() {
  allowUnload = true;
  props.host.profileEditor.setDirty(false);
  props.host.profileEditor.closeWindow();
}

watchEffect((onCleanup) => {
  const host = props.host;
  const profileId = props.profileId;
  let stale = false;

  contentValue = null;
  savedContentValue = null;
  content.value = null;
  savedContent.value = null;
  checkError.value = null;
  canUndo.value = false;
  canRedo.value = false;
  confirmingClose.value = false;
  allowUnload = false;
  checkScheduler.cancel();

  host.profiles
    .readContent(profileId)
    .then((value) => {
      if (stale) {
        return;
      }
      contentValue = value;
      savedContentValue = value;
      content.value = value;
      savedContent.value = value;
      editorLoadKey.value += 1;
    })
    .catch((error: unknown) => {
      if (stale) {
        return;
      }
      showError(error);
      closeWindow();
    });

  onCleanup(() => {
    stale = true;
    checkScheduler.cancel();
  });
});

watchEffect((onCleanup) => {
  const host = props.host;
  let cancelled = false;
  host.configuration
    .generateSchema()
    .then((rawSchema) => {
      if (!cancelled) {
        schema.value = JSON.parse(rawSchema) as JsonEditorSchema;
      }
    })
    .catch(() => {});
  onCleanup(() => {
    cancelled = true;
  });
});

const changed = computed(
  () => !props.readOnly && content.value !== null && content.value !== savedContent.value,
);

watchEffect((onCleanup) => {
  const dirty = changed.value;
  props.host.profileEditor.setDirty(dirty);
  if (!dirty) {
    return;
  }
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (allowUnload) {
      return;
    }
    event.preventDefault();
    event.returnValue = "";
  };
  window.addEventListener("beforeunload", onBeforeUnload);
  onCleanup(() => {
    window.removeEventListener("beforeunload", onBeforeUnload);
  });
});

watchEffect((onCleanup) => {
  const host = props.host;
  const readOnly = props.readOnly;
  const unsubscribe = host.profileEditor.onCloseRequested(() => {
    if (!readOnly && contentValue !== null && contentValue !== savedContentValue) {
      confirmingClose.value = true;
    } else {
      closeWindow();
    }
  });
  onCleanup(unsubscribe);
});

const title = computed(() => (props.readOnly ? t("View Content") : t("Edit Content")));

watchEffect(() => {
  document.title = title.value;
});

function edit(value: string, undoAvailable: boolean, redoAvailable: boolean) {
  contentValue = value;
  props.host.profileEditor.setDirty(!props.readOnly && value !== savedContentValue);
  content.value = value;
  canUndo.value = undoAvailable;
  canRedo.value = redoAvailable;
  if (!(editorRef.value?.isCompletionActive() ?? false)) {
    checkError.value = null;
  }
  if (value.trim() === "") {
    checkScheduler.cancel();
    return;
  }
  checkScheduler.schedule();
}

function format() {
  const current = contentValue;
  if (current === null || busy.value) {
    return;
  }
  busy.value = true;
  props.host.configuration
    .format(current)
    .then((formatted) => {
      if (formatted !== contentValue) {
        editorRef.value?.replaceAll(formatted);
      }
      checkError.value = null;
    })
    .catch((error: unknown) => {
      checkError.value = describeError(error).message;
    })
    .finally(() => {
      busy.value = false;
    });
}

async function save(): Promise<boolean> {
  const nextSavedContent = contentValue;
  if (nextSavedContent === null || props.readOnly) {
    return false;
  }
  busy.value = true;
  try {
    await props.host.profiles.writeContent(props.profileId, nextSavedContent);
    savedContentValue = nextSavedContent;
    const savedAllChanges = contentValue === nextSavedContent;
    props.host.profileEditor.setDirty(!savedAllChanges);
    savedContent.value = nextSavedContent;
    return savedAllChanges;
  } catch (error) {
    showError(error);
    return false;
  } finally {
    busy.value = false;
  }
}

function onEditorSave() {
  if (!props.readOnly && !busy.value) {
    void save();
  }
}

function onCompletionOpenChange(open: boolean) {
  if (!open) {
    checkScheduler.unblocked();
  }
}

function copyContent() {
  void navigator.clipboard.writeText(content.value ?? "").catch(() => {});
}

function saveAndClose() {
  void save().then((saved) => {
    if (saved) {
      closeWindow();
    }
  });
}

watchEffect((onCleanup) => {
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      props.readOnly ||
      !(event.metaKey || event.ctrlKey) ||
      event.altKey ||
      event.shiftKey ||
      event.key.toLowerCase() !== "s"
    ) {
      return;
    }
    event.preventDefault();
    if (!busy.value && changed.value) {
      void save();
    }
  };
  window.addEventListener("keydown", onKeyDown);
  onCleanup(() => {
    window.removeEventListener("keydown", onKeyDown);
  });
});

onBeforeUnmount(() => {
  checkScheduler.cancel();
});
</script>

<template>
  <div :class="styles.profileEditorWindow">
    <DesktopToolbar window :title="title">
      <template v-if="!readOnly" #title-controls>
        <AppIconButton
          :title="t('Save')"
          :aria-label="t('Save')"
          :disabled="busy || !changed"
          @click="void save()"
        >
          <AppIcon name="save" :size="18" />
        </AppIconButton>
      </template>
      <template v-if="readOnly" #controls>
        <AppButton :disabled="content === null" @click="copyContent">
          {{ t("Copy") }}
        </AppButton>
      </template>
    </DesktopToolbar>

    <main :class="styles.profileEditorContent">
      <div v-if="savedContent === null" :class="styles.profileEditor" />
      <JsonEditor
        v-else
        :key="`${profileId}:${readOnly}:${editorLoadKey}`"
        ref="editorRef"
        :class="styles.profileEditor"
        :initial-value="savedContent"
        :read-only="readOnly"
        :schema="schema"
        @change="edit"
        @save="onEditorSave"
        @completion-open-change="onCompletionOpenChange"
      />

      <div v-if="checkError !== null" :class="['banner error', styles.editorBanner]">
        <span :class="styles.editorBannerMessage">{{ checkError }}</span>
        <AppIconButton :title="t('Close')" @click="checkError = null">
          <AppIcon name="close" :size="14" />
        </AppIconButton>
      </div>

      <div
        v-if="!readOnly && savedContent !== null"
        :class="styles.editorToolbar"
        role="toolbar"
        :aria-label="t('Edit Content')"
      >
        <button
          type="button"
          :class="styles.editorKey"
          :title="t('Undo')"
          :aria-label="t('Undo')"
          :disabled="!canUndo"
          @pointerdown.prevent
          @click="editorRef?.undo()"
        >
          <AppIcon name="undo" :size="16" />
        </button>
        <button
          type="button"
          :class="styles.editorKey"
          :title="t('Redo')"
          :aria-label="t('Redo')"
          :disabled="!canRedo"
          @pointerdown.prevent
          @click="editorRef?.redo()"
        >
          <AppIcon name="redo" :size="16" />
        </button>
        <button
          type="button"
          :class="styles.editorKey"
          :disabled="busy"
          @pointerdown.prevent
          @click="format"
        >
          {{ t("Format") }}
        </button>
        <span :class="styles.editorToolbarDivider" aria-hidden="true" />
        <button
          v-for="symbol in EDITOR_SYMBOLS"
          :key="symbol"
          type="button"
          :class="[styles.editorKey, styles.editorSymbol]"
          @pointerdown.prevent
          @click="editorRef?.insertSymbol(symbol)"
        >
          {{ symbol }}
        </button>
      </div>
    </main>

    <AppDialog v-model="confirmingClose" :title="t('Unsaved Changes')">
      <p class="dialog-message">
        {{ t("Do you want to save the changes you made?") }}
      </p>
      <div class="row-actions dialog-actions">
        <AppButton variant="danger" @click="closeWindow">
          {{ t("Don't Save") }}
        </AppButton>
        <AppButton @click="confirmingClose = false">
          {{ t("Cancel") }}
        </AppButton>
        <AppButton variant="primary" :disabled="busy" @click="saveAndClose">
          {{ t("Save") }}
        </AppButton>
      </div>
    </AppDialog>
  </div>
</template>
