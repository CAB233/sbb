<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { MiuixInput } from "miuix-vue";

import { createServerId, normalizeServerUrl, type Server } from "../api/config";
import { DaemonApi } from "../api/daemon";
import { useDiagnosedConnectError } from "../app/connectError";
import type { AccentPreference, ThemePreference } from "../app/context";
import { useI18n, type Translate } from "../app/i18n";
import ReachabilityIndicator from "../components/ReachabilityIndicator.vue";
import {
  AccentMenu,
  AppButton,
  AppField,
  AppIcon,
  AppSpinner,
  Brand,
  LanguageSelect,
  SecretInput,
  ThemeSelect,
} from "../components/ui";
import { useServerReachability } from "../components/useServerReachability";
import { guessApiBaseUrl } from "../lib/connectivity";
import { checkServerReachable } from "../lib/reachability";
import styles from "./SetupView.module.css";

const CONNECT_TIMEOUT_MS = 8000;
const AUTODETECT_TIMEOUT_MS = 8000;

async function testConnection(
  server: Server,
  language: string,
  signal: AbortSignal,
  t: Translate,
): Promise<void> {
  const api = new DaemonApi(server, language);
  for await (const _ of api.client.subscribeServiceStatus({}, { signal })) {
    void _;
    return;
  }
  throw new Error(t("Stream ended without a status message"));
}

defineProps<{
  theme: ThemePreference;
  accent: AccentPreference;
}>();

const emit = defineEmits<{
  create: [server: Server];
  themeChange: [theme: ThemePreference];
  accentChange: [accent: AccentPreference];
}>();

const { t, language } = useI18n();
const name = ref("");
const url = ref("");
const secret = ref("");
const connecting = ref(false);
const error = ref<{ message: string; url: string } | null>(null);
const errorDetail = useDiagnosedConnectError(
  () => error.value?.message ?? null,
  () => error.value?.url ?? "",
);
const reachability = useServerReachability(url, secret);
let activeController: AbortController | null = null;

onBeforeUnmount(() => {
  activeController?.abort();
  activeController = null;
});

watch(
  language,
  (lang, _prev, onCleanup) => {
    const candidate = guessApiBaseUrl(location.href);
    if (candidate === null) {
      return;
    }
    const normalized = normalizeServerUrl(candidate);
    if (normalized === "") {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AUTODETECT_TIMEOUT_MS);
    void checkServerReachable(normalized, "", lang, controller.signal)
      .then((reachable) => {
        if (reachable && url.value === "") {
          url.value = normalized;
        }
      })
      .finally(() => clearTimeout(timer));
    onCleanup(() => {
      controller.abort();
      clearTimeout(timer);
    });
  },
  { immediate: true },
);

const normalizedUrl = computed(() => normalizeServerUrl(url.value));
const valid = computed(() => normalizedUrl.value !== "");

async function submit() {
  if (!valid.value || connecting.value) {
    return;
  }
  const controller = new AbortController();
  activeController = controller;
  let timer: ReturnType<typeof setTimeout> | undefined;
  connecting.value = true;
  error.value = null;
  try {
    const server: Server = {
      id: createServerId(),
      name: name.value.trim(),
      url: normalizedUrl.value,
      secret: secret.value,
    };
    await Promise.race([
      testConnection(server, language.value, controller.signal, t),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(
            new Error(
              t("Connection timed out after {seconds} seconds", {
                seconds: CONNECT_TIMEOUT_MS / 1000,
              }),
            ),
          );
        }, CONNECT_TIMEOUT_MS);
      }),
    ]);
    emit("create", server);
  } catch (connectError) {
    error.value = {
      message: connectError instanceof Error ? connectError.message : String(connectError),
      url: normalizedUrl.value,
    };
  } finally {
    clearTimeout(timer);
    connecting.value = false;
  }
}
</script>

<template>
  <div class="setup">
    <div class="setup-panel">
      <Brand />
      <form @submit.prevent="void submit()">
        <AppField :label="t('Name')">
          <MiuixInput
            v-model="name"
            :placeholder="t('Optional')"
            :disabled="connecting"
          />
        </AppField>
        <AppField :label="t('URL')">
          <MiuixInput
            v-model="url"
            :placeholder="t('Required')"
            :disabled="connecting"
          />
        </AppField>
        <AppField :label="t('Secret')">
          <template #default="{ id }">
            <SecretInput
              :id="id"
              v-model="secret"
              :placeholder="t('Optional')"
              :disabled="connecting"
            />
          </template>
        </AppField>
        <ReachabilityIndicator
          v-if="error === null"
          :reachability="reachability"
          :url="url"
        />
        <div
          v-if="errorDetail !== null"
          class="banner error"
        >
          <AppIcon name="warning_amber" />
          <div>{{ errorDetail }}</div>
        </div>
        <AppButton
          variant="primary"
          :class="styles.setupSubmit"
          type="submit"
          :disabled="!valid || connecting || reachability.status !== 'online'"
        >
          <AppSpinner
            v-if="connecting"
            :size="16"
          />
          {{ connecting ? t("Connecting...") : t("Connect") }}
        </AppButton>
      </form>
      <div :class="styles.setupFooter">
        <div class="settings-row">
          <span class="settings-row-label">{{ t("Appearance") }}</span>
          <ThemeSelect
            :model-value="theme"
            @update:model-value="emit('themeChange', $event)"
          />
        </div>
        <div class="settings-row">
          <span class="settings-row-label">{{ t("Theme") }}</span>
          <AccentMenu
            :model-value="accent"
            open-up
            @update:model-value="emit('accentChange', $event)"
          />
        </div>
        <div class="settings-row">
          <span class="settings-row-label">{{ t("Language") }}</span>
          <LanguageSelect />
        </div>
      </div>
    </div>
  </div>
</template>
