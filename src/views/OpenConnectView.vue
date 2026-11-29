<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from "vue";
import { MiuixCard, MiuixInput, MiuixSmallTitle } from "miuix-vue";

import { formatRelativeTime, type DelayTone } from "../api/format";
import { useStream } from "../api/stream";
import { useApi, useNow } from "../app/context";
import { useDesktopHost } from "../app/desktop";
import { showError } from "../app/errorStore";
import { useI18n } from "../app/i18n";
import StreamStates from "../components/StreamStates.vue";
import ToolsPageHeader from "../components/ToolsPageHeader.vue";
import {
  AppButton,
  AppCard,
  AppField,
  AppSelect,
  AppSpinner,
  DataLine,
  SecretInput,
  StateDot,
  type SelectOption,
} from "../components/ui";
import type { OpenConnectAuthFormField } from "../gen/daemon/started_service_pb";
import styles from "./OpenConnectView.module.css";

const STATE_TONES: Record<string, DelayTone> = {
  connecting: "medium",
  "auth-pending": "bad",
  connected: "good",
  error: "bad",
};

const { tag } = defineProps<{
  tag: string;
}>();

const api = useApi();
const desktop = useDesktopHost();
const { t, language } = useI18n();
const now = useNow(30_000);
const status = useStream(() => api.value.openConnect);

const endpoint = computed(() =>
  status.value.data.endpoints.find((entry) => entry.endpointTag === tag),
);
const authChallenge = computed(() =>
  endpoint.value?.state === "auth-pending" ? endpoint.value.authChallenge : undefined,
);

const pageTitle = computed(() =>
  status.value.data.endpoints.length > 1 && tag !== ""
    ? `OpenConnect: ${tag}`
    : "OpenConnect",
);

const tunnelInfo = computed(() =>
  endpoint.value?.state === "connected" ? endpoint.value.tunnelInfo : undefined,
);
const tunnelIpv4 = computed(() => tunnelInfo.value?.ipv4.filter(Boolean).join(", ") ?? "");
const tunnelIpv6 = computed(() => tunnelInfo.value?.ipv6.filter(Boolean).join(", ") ?? "");
const tunnelDns = computed(() => tunnelInfo.value?.dns.filter(Boolean).join(", ") ?? "");

watch(
  () => endpoint.value?.error ?? "",
  (message) => {
    if (message !== "") {
      showError(message);
    }
  },
  { immediate: true },
);

watch(
  () => authChallenge.value?.error ?? "",
  (message) => {
    if (message !== "") {
      showError(message);
    }
  },
  { immediate: true },
);

const browserBusy = shallowRef(false);
let activeBrowserSessionID: string | null = null;
let disposed = false;

function cancelActiveBrowserSession() {
  if (desktop.value && activeBrowserSessionID !== null) {
    desktop.value.openConnectBrowser.cancel(activeBrowserSessionID);
    activeBrowserSessionID = null;
  }
}

onBeforeUnmount(() => {
  disposed = true;
  cancelActiveBrowserSession();
});

const formPhase = shallowRef<"idle" | "submitting" | "submitted">("idle");
const formValues = shallowRef<Record<string, string>>({});
const authFormRef = useTemplateRef<HTMLFormElement>("authFormRef");

function initialFieldValue(field: OpenConnectAuthFormField): string {
  if (field.kind !== "select") {
    return field.value;
  }
  return field.options.some((option) => option.value === field.value)
    ? field.value
    : (field.options[0]?.value ?? "");
}

const formFieldOptions = computed<Record<string, SelectOption<string>[]>>(() => {
  const challenge = authChallenge.value;
  if (challenge?.challenge.case !== "form") {
    return {};
  }
  return Object.fromEntries(
    challenge.challenge.value.fields
      .filter((field) => field.kind === "select")
      .map((field) => [
        field.submissionKey,
        field.options.map((option) => ({ value: option.value, label: option.label })),
      ]),
  );
});

const challengeKey = computed(() =>
  endpoint.value && authChallenge.value
    ? `${endpoint.value.endpointTag}:${authChallenge.value.id}`
    : null,
);

watch(
  challengeKey,
  async (_next, _prev, onCleanup) => {
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });

    cancelActiveBrowserSession();
    browserBusy.value = false;
    formPhase.value = "idle";

    const challenge = authChallenge.value;
    if (challenge?.challenge.case === "form") {
      const fields = challenge.challenge.value.fields;
      const initial = Object.fromEntries(
        fields.map((field) => [field.submissionKey, initialFieldValue(field)]),
      );
      formValues.value = initial;
      const firstEmpty = fields.findIndex((field) => (initial[field.submissionKey] ?? "") === "");
      if (firstEmpty >= 0) {
        await nextTick();
        if (cancelled) {
          return;
        }
        const fieldContainers = authFormRef.value?.querySelectorAll<HTMLElement>("[data-auth-field]");
        const target = fieldContainers?.[firstEmpty]?.querySelector<HTMLElement>(
          "input, button.select",
        );
        target?.focus();
      }
    } else {
      formValues.value = {};
    }
  },
  { immediate: true },
);

async function authenticateBrowser() {
  const currentDesktop = desktop.value;
  const currentEndpoint = endpoint.value;
  const currentChallenge = authChallenge.value;
  if (
    !currentDesktop ||
    !currentEndpoint ||
    !currentChallenge ||
    currentChallenge.challenge.case !== "browser" ||
    browserBusy.value
  ) {
    return;
  }
  const request = currentChallenge.challenge.value;
  const expectedKey = challengeKey.value;
  const sessionID = crypto.randomUUID();
  activeBrowserSessionID = sessionID;
  browserBusy.value = true;
  let submitted = false;
  try {
    const storageID = request.cacheID
      ? `${request.cacheID}:${currentEndpoint.endpointTag}`
      : currentEndpoint.endpointTag;
    const result = await currentDesktop.openConnectBrowser.authenticate(
      sessionID,
      storageID,
      request,
    );
    if (result && !disposed && challengeKey.value === expectedKey) {
      await api.value.client.submitOpenConnectAuthResponse({
        endpointTag: currentEndpoint.endpointTag,
        challengeID: currentChallenge.id,
        response: {
          case: "browser",
          value: result,
        },
      });
      submitted = true;
    }
  } catch (error: unknown) {
    currentDesktop.openConnectBrowser.cancel(sessionID);
    if (!disposed) {
      showError(error);
    }
  } finally {
    if (activeBrowserSessionID === sessionID) {
      activeBrowserSessionID = null;
    }
    if (!disposed && !submitted) {
      browserBusy.value = false;
    }
  }
}

async function restartBrowserAuth() {
  const currentEndpoint = endpoint.value;
  const currentChallenge = authChallenge.value;
  if (!currentEndpoint || !currentChallenge || browserBusy.value) {
    return;
  }
  browserBusy.value = true;
  try {
    await api.value.client.cancelOpenConnectAuthChallenge({
      endpointTag: currentEndpoint.endpointTag,
      challengeID: currentChallenge.id,
    });
  } catch (error: unknown) {
    if (!disposed) {
      showError(error);
    }
  } finally {
    if (!disposed) {
      browserBusy.value = false;
    }
  }
}

function setFieldValue(key: string, next: string) {
  formValues.value = { ...formValues.value, [key]: next };
}

function submitForm() {
  const currentEndpoint = endpoint.value;
  const currentChallenge = authChallenge.value;
  if (!currentEndpoint || !currentChallenge || formPhase.value === "submitting") {
    return;
  }
  formPhase.value = "submitting";
  const expectedKey = challengeKey.value;
  api.value.client
    .submitOpenConnectAuthResponse({
      endpointTag: currentEndpoint.endpointTag,
      challengeID: currentChallenge.id,
      response: {
        case: "form",
        value: { values: { ...formValues.value } },
      },
    })
    .then(() => {
      if (!disposed && challengeKey.value === expectedKey) {
        formPhase.value = "submitted";
      }
    })
    .catch((error: unknown) => {
      if (!disposed) {
        formPhase.value = "idle";
        showError(error);
      }
    });
}
</script>

<template>
  <div class="page">
    <ToolsPageHeader :title="pageTitle" />
    <StreamStates
      :snapshot="status"
      :loaded="status.data.loaded"
      :empty="!endpoint"
      empty-icon="route"
      :empty-message="t('Endpoint not found')"
    />
    <div v-if="endpoint" class="settings-stack">
      <section class="miuix-section">
        <MiuixSmallTitle :text="t('Status')" />
        <MiuixCard>
          <div :class="styles.detailLines">
            <DataLine :label="t('State')">
              <template #value>
                <span :class="styles.stateValue">
                  <StateDot :tone="STATE_TONES[endpoint.state] ?? 'neutral'" />
                  {{ endpoint.stateText }}
                </span>
              </template>
            </DataLine>
            <template v-if="tunnelInfo">
              <DataLine v-if="tunnelInfo.server" :label="t('Server')" :value="tunnelInfo.server" mono />
              <DataLine v-if="tunnelInfo.flavor" :label="t('Flavor')" :value="tunnelInfo.flavor" mono />
              <DataLine
                v-if="tunnelInfo.transport"
                :label="t('Transport')"
                :value="tunnelInfo.transport"
                mono
              />
              <DataLine v-if="tunnelIpv4" :label="t('IPv4')" :value="tunnelIpv4" mono />
              <DataLine v-if="tunnelIpv6" :label="t('IPv6')" :value="tunnelIpv6" mono />
              <DataLine v-if="tunnelDns" :label="t('DNS')" :value="tunnelDns" mono />
              <DataLine
                v-if="tunnelInfo.mtu > 0"
                :label="t('MTU')"
                :value="String(tunnelInfo.mtu)"
                mono
              />
              <DataLine
                v-if="tunnelInfo.connectedSince > 0n"
                :label="t('Connected')"
                :value="formatRelativeTime(Number(tunnelInfo.connectedSince) * 1000, now, language)"
              />
            </template>
          </div>
        </MiuixCard>
      </section>

      <section v-if="authChallenge" class="miuix-section">
        <MiuixSmallTitle :text="t('Authentication')" />
        <AppCard :class="styles.authCard">
          <div v-if="authChallenge.banner" :class="styles.quoteBanner">
            {{ authChallenge.banner }}
          </div>
          <p v-if="authChallenge.message" :class="styles.message">
            {{ authChallenge.message }}
          </p>

          <template v-if="authChallenge.challenge.case === 'browser'">
            <div v-if="desktop" :class="styles.actions">
              <AppButton
                variant="primary"
                :disabled="browserBusy"
                @click="void authenticateBrowser()"
              >
                <AppSpinner v-if="browserBusy" />
                {{ t("Continue") }}
              </AppButton>
              <AppButton :disabled="browserBusy" @click="void restartBrowserAuth()">
                {{ t("Cancel") }}
              </AppButton>
            </div>
            <p v-else :class="styles.message">
              {{ t("Browser SSO requires the native desktop application") }}
            </p>
          </template>

          <template v-else-if="authChallenge.challenge.case === 'form'">
            <div v-if="formPhase === 'submitted'" :class="styles.verifying" role="status">
              <AppSpinner />
              {{ t("Verifying") }}
            </div>
            <form v-else ref="authFormRef" :class="styles.authForm" @submit.prevent="submitForm">
              <template
                v-for="field in authChallenge.challenge.value.fields"
                :key="field.submissionKey"
              >
                <div v-if="field.kind === 'select'" data-auth-field>
                  <AppField :label="field.label || field.name">
                    <template #default="{ id }">
                      <AppSelect
                        :id="id"
                        :model-value="formValues[field.submissionKey] ?? ''"
                        :options="formFieldOptions[field.submissionKey] ?? []"
                        :disabled="formPhase === 'submitting'"
                        @update:model-value="setFieldValue(field.submissionKey, $event)"
                      />
                    </template>
                  </AppField>
                </div>
                <div v-else-if="field.kind === 'password'" data-auth-field>
                  <AppField :label="field.label || field.name">
                    <template #default="{ id }">
                      <SecretInput
                        :id="id"
                        :model-value="formValues[field.submissionKey] ?? ''"
                        autocomplete="off"
                        :disabled="formPhase === 'submitting'"
                        @update:model-value="setFieldValue(field.submissionKey, $event)"
                      />
                    </template>
                  </AppField>
                </div>
                <div v-else class="field" data-auth-field>
                  <span class="field-label">{{ field.label || field.name }}</span>
                  <MiuixInput
                    :model-value="formValues[field.submissionKey] ?? ''"
                    :disabled="formPhase === 'submitting'"
                    @update:model-value="setFieldValue(field.submissionKey, $event)"
                  />
                </div>
              </template>
              <div :class="styles.actions">
                <AppButton
                  variant="primary"
                  type="submit"
                  :disabled="formPhase === 'submitting'"
                >
                  <AppSpinner v-if="formPhase === 'submitting'" />
                  {{
                    authChallenge.challenge.value.fields.length === 0
                      ? t("Continue")
                      : t("Submit")
                  }}
                </AppButton>
              </div>
            </form>
          </template>

          <div v-else :class="styles.verifying" role="status">
            <AppSpinner />
            {{ t("Verifying") }}
          </div>
        </AppCard>
      </section>
    </div>
  </div>
</template>
