<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { appendFileHeaderMetaToBuffer, blockToBinary, createEncoder } from "luby-transform";
import { MiuixSlider } from "miuix-vue";

import type { DesktopHost, DesktopProfile } from "../app/desktop";
import { showError } from "../app/errorStore";
import { useI18n } from "../app/i18n";
import { AppButton, AppDialog, AppSpinner, QRCode } from "../components/ui";
import styles from "./ProfileQRSDialog.module.css";

const QRS_URL_PREFIX = "https://qrss.netlify.app/#";
const DEFAULT_FPS = 10;
const DEFAULT_SLICE_SIZE = 500;
const FPS_MIN = 1;
const FPS_MAX = 60;
const FPS_STEP = 1;
const SLICE_MIN = 100;
const SLICE_MAX = 1500;
const SLICE_STEP = 100;

const { host, profile } = defineProps<{
  host: DesktopHost;
  profile: DesktopProfile | null;
}>();

const model = defineModel<boolean>({ default: true });

const emit = defineEmits<{
  close: [];
}>();

const { t, language } = useI18n();
const payload = shallowRef<Uint8Array | null>(null);
const fountain = shallowRef<ReturnType<ReturnType<typeof createEncoder>["fountain"]> | null>(
  null,
);
const fps = shallowRef(DEFAULT_FPS);
const sliceSize = shallowRef(DEFAULT_SLICE_SIZE);
const frame = shallowRef<string | null>(null);

const isOpen = computed(() => model.value && profile !== null);
const isRtl = computed(() => language.value === "fa");

function closeDialog() {
  model.value = false;
  emit("close");
}

function onDialogUpdate(next: boolean) {
  if (!next) {
    closeDialog();
  }
}

watch(
  [isOpen, () => host, () => profile?.id ?? null],
  ([open, currentHost], _prev, onCleanup) => {
    if (!open || profile === null) {
      payload.value = null;
      return;
    }
    const currentProfile = profile;
    payload.value = null;
    frame.value = null;
    fps.value = DEFAULT_FPS;
    sliceSize.value = DEFAULT_SLICE_SIZE;

    let stale = false;
    onCleanup(() => {
      stale = true;
    });

    currentHost.profiles
      .encodeData(currentProfile.id)
      .then((data) => {
        if (!stale) {
          payload.value = appendFileHeaderMetaToBuffer(data, {
            filename: `${currentProfile.name}.bpf`,
            contentType: "application/octet-stream",
          });
        }
      })
      .catch((error: unknown) => {
        if (!stale) {
          showError(error);
          closeDialog();
        }
      });
  },
  { immediate: true },
);

watch(
  [isOpen, payload, sliceSize],
  ([open, currentPayload, currentSliceSize]) => {
    fountain.value =
      open && currentPayload !== null
        ? createEncoder(currentPayload, currentSliceSize).fountain()
        : null;
  },
  { immediate: true },
);

watch(
  [isOpen, fountain, fps],
  ([open, currentFountain, currentFps], _prev, onCleanup) => {
    if (!open || currentFountain === null) {
      return;
    }
    const nextFrame = () => {
      const result = currentFountain.next();
      if (result.done) {
        return;
      }
      let raw = "";
      for (const byte of blockToBinary(result.value)) {
        raw += String.fromCharCode(byte);
      }
      frame.value = QRS_URL_PREFIX + btoa(raw);
    };
    nextFrame();
    const timer = window.setInterval(nextFrame, 1000 / currentFps);
    onCleanup(() => {
      window.clearInterval(timer);
    });
  },
  { immediate: true },
);

function adjustSlider(
  event: KeyboardEvent,
  current: number,
  min: number,
  max: number,
  step: number,
  apply: (value: number) => void,
) {
  const direction = isRtl.value ? -1 : 1;
  let next: number | null = null;
  if (event.key === "ArrowRight") {
    next = current + step * direction;
  } else if (event.key === "ArrowLeft") {
    next = current - step * direction;
  } else if (event.key === "ArrowUp") {
    next = current + step;
  } else if (event.key === "ArrowDown") {
    next = current - step;
  } else if (event.key === "Home") {
    next = min;
  } else if (event.key === "End") {
    next = max;
  }
  if (next !== null) {
    event.preventDefault();
    apply(Math.max(min, Math.min(max, next)));
  }
}

function onFpsKeydown(event: KeyboardEvent) {
  adjustSlider(event, fps.value, FPS_MIN, FPS_MAX, FPS_STEP, (value) => {
    fps.value = value;
  });
}

function onSliceSizeKeydown(event: KeyboardEvent) {
  adjustSlider(event, sliceSize.value, SLICE_MIN, SLICE_MAX, SLICE_STEP, (value) => {
    sliceSize.value = value;
  });
}
</script>

<template>
  <AppDialog
    :model-value="isOpen"
    :title="t('Share as QRS Code')"
    @update:model-value="onDialogUpdate"
  >
    <QRCode v-if="frame !== null" :value="frame" />
    <div v-else :class="styles.placeholder">
      <AppSpinner :size="24" />
    </div>

    <div :class="styles.slider">
      <div :class="styles.sliderHeader">
        <span>{{ t("FPS") }}</span>
        <span :class="styles.sliderValue">{{ fps }}</span>
      </div>
      <MiuixSlider
        v-model="fps"
        :min="FPS_MIN"
        :max="FPS_MAX"
        :step="FPS_STEP"
        :reverse-direction="isRtl"
        :aria-label="t('FPS')"
        @keydown="onFpsKeydown"
      />
    </div>

    <div :class="styles.slider">
      <div :class="styles.sliderHeader">
        <span>{{ t("Slice Size") }}</span>
        <span :class="styles.sliderValue">{{ sliceSize }}</span>
      </div>
      <MiuixSlider
        v-model="sliceSize"
        :min="SLICE_MIN"
        :max="SLICE_MAX"
        :step="SLICE_STEP"
        :reverse-direction="isRtl"
        :aria-label="t('Slice Size')"
        @keydown="onSliceSizeKeydown"
      />
    </div>

    <div class="row-actions dialog-actions">
      <AppButton href="https://github.com/qifi-dev/qrs" target="_blank" rel="noreferrer">
        {{ t("What is QRS") }}
      </AppButton>
      <AppButton variant="primary" @click="closeDialog">
        {{ t("Close") }}
      </AppButton>
    </div>
  </AppDialog>
</template>
