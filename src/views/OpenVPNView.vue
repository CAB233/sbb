<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from "vue";
import { MiuixCard, MiuixInput, MiuixSmallTitle } from "miuix-vue";

import { formatRelativeTime, isHttpUrl, type DelayTone } from "../api/format";
import { useStream } from "../api/stream";
import { useApi, useNow } from "../app/context";
import { showError } from "../app/errorStore";
import { useI18n } from "../app/i18n";
import StreamStates from "../components/StreamStates.vue";
import ToolsPageHeader from "../components/ToolsPageHeader.vue";
import {
  AppButton,
  AppCard,
  AppDialog,
  AppField,
  AppSpinner,
  CopyValue,
  DataLine,
  QRCode,
  SecretInput,
  StateDot,
} from "../components/ui";
import styles from "./OpenVPNView.module.css";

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
const { t, language } = useI18n();
const now = useNow();
const status = useStream(() => api.value.openVPN);

const endpoint = computed(() =>
  status.value.data.endpoints.find((entry) => entry.endpointTag === tag),
);
const challenge = computed(() =>
  endpoint.value?.state === "auth-pending" ? endpoint.value.challenge : undefined,
);
const visibleChallenge = computed(() => {
  const current = challenge.value;
  if (
    current &&
    (current.kind === "open-url" || current.kind === "credentials" || current.kind === "secret")
  ) {
    return current;
  }
  return undefined;
});

const pageTitle = computed(() =>
  status.value.data.endpoints.length > 1 && tag !== ""
    ? `OpenVPN: ${tag}`
    : "OpenVPN",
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
  () => challenge.value?.previousError ?? "",
  (message) => {
    if (message !== "") {
      showError(message);
    }
  },
  { immediate: true },
);

const qrOpen = shallowRef(false);
const qrUrl = shallowRef("");

watch(
  () => (visibleChallenge.value?.kind === "open-url" ? visibleChallenge.value.url : ""),
  (url) => {
    if (url !== "") {
      qrUrl.value = url;
    }
  },
  { immediate: true },
);

function openQrDialog() {
  if (visibleChallenge.value?.kind === "open-url") {
    qrUrl.value = visibleChallenge.value.url;
  }
  qrOpen.value = true;
}

const phase = shallowRef<"idle" | "submitting" | "submitted">("idle");
const username = shallowRef("");
const password = shallowRef("");
const secret = shallowRef("");
const formRef = useTemplateRef<HTMLFormElement>("formRef");
let disposed = false;

onBeforeUnmount(() => {
  disposed = true;
});

watch(
  () => visibleChallenge.value?.id ?? null,
  async (_id, _prev, onCleanup) => {
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });

    phase.value = "idle";
    const current = visibleChallenge.value;
    username.value = current?.username ?? "";
    password.value = "";
    secret.value = "";

    if (!current || (current.kind !== "credentials" && current.kind !== "secret")) {
      return;
    }
    await nextTick();
    if (cancelled) {
      return;
    }
    let selector: string | null = null;
    if (current.kind === "credentials") {
      selector = username.value ? "[data-field='password'] input" : "[data-field='username'] input";
    } else if (current.kind === "secret") {
      selector = "[data-field='response'] input";
    }
    if (selector) {
      formRef.value?.querySelector<HTMLInputElement>(selector)?.focus();
    }
  },
  { immediate: true },
);

const deadlineMs = computed(() => Number(visibleChallenge.value?.deadline ?? 0n) * 1000);
const remainingSeconds = computed(() =>
  Math.max(0, Math.ceil((deadlineMs.value - now.value) / 1000)),
);
const deadlineLabel = computed(
  () =>
    `${Math.floor(remainingSeconds.value / 60)}:${String(remainingSeconds.value % 60).padStart(2, "0")}`,
);
const expired = computed(() => deadlineMs.value > 0 && deadlineMs.value <= now.value);
const submitting = computed(() => phase.value === "submitting");

function submitChallenge() {
  const currentEndpoint = endpoint.value;
  const currentChallenge = visibleChallenge.value;
  if (!currentEndpoint || !currentChallenge || submitting.value || expired.value) {
    return;
  }
  const kind = currentChallenge.kind;
  const expectedId = currentChallenge.id;
  phase.value = "submitting";
  api.value.client
    .submitOpenVPNChallengeResponse({
      endpointTag: currentEndpoint.endpointTag,
      challengeID: currentChallenge.id,
      username: kind === "credentials" ? username.value : "",
      password: kind === "credentials" ? password.value : "",
      secret: secret.value,
    })
    .then(() => {
      if (!disposed && visibleChallenge.value?.id === expectedId) {
        phase.value = "submitted";
      }
    })
    .catch((error: unknown) => {
      if (!disposed) {
        if (visibleChallenge.value?.id === expectedId) {
          phase.value = "idle";
        }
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
              <DataLine v-if="tunnelInfo.network" :label="t('Network')" :value="tunnelInfo.network" mono />
              <DataLine v-if="tunnelInfo.cipher" :label="t('Cipher')" :value="tunnelInfo.cipher" mono />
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

      <section v-if="visibleChallenge" class="miuix-section">
        <MiuixSmallTitle :text="t('Authentication')" />
        <AppCard :class="styles.authCard">
          <template v-if="visibleChallenge.kind === 'open-url'">
            <div :class="styles.actions">
              <AppButton
                v-if="isHttpUrl(visibleChallenge.url)"
                :href="visibleChallenge.url"
                target="_blank"
                rel="noreferrer"
              >
                {{ t("Open auth URL") }}
              </AppButton>
              <AppButton @click="openQrDialog">
                {{ t("Show auth URL QR code") }}
              </AppButton>
            </div>
          </template>

          <template v-else>
            <div v-if="phase === 'submitted'" :class="styles.verifying" role="status">
              <AppSpinner />
              {{ t("Verifying") }}
            </div>
            <form v-else ref="formRef" :class="styles.authForm" @submit.prevent="submitChallenge">
              <p v-if="visibleChallenge.message" :class="styles.message">
                {{ visibleChallenge.message }}
              </p>
              <div
                v-if="deadlineMs > 0"
                :class="[styles.deadline, remainingSeconds === 0 && styles.expired]"
              >
                {{ deadlineLabel }}
              </div>

              <template v-if="visibleChallenge.kind === 'credentials'">
                <div class="field" data-field="username">
                  <span class="field-label">{{ t("Username") }}</span>
                  <MiuixInput v-model="username" :disabled="submitting || expired" />
                </div>
                <div data-field="password">
                  <AppField :label="t('Password')">
                    <template #default="{ id }">
                      <SecretInput
                        :id="id"
                        v-model="password"
                        autocomplete="off"
                        :disabled="submitting || expired"
                      />
                    </template>
                  </AppField>
                </div>
                <template v-if="visibleChallenge.secretMessage">
                  <div v-if="visibleChallenge.echo" class="field" data-field="secret">
                    <span class="field-label">{{ visibleChallenge.secretMessage }}</span>
                    <MiuixInput v-model="secret" :disabled="submitting || expired" />
                  </div>
                  <div v-else data-field="secret">
                    <AppField :label="visibleChallenge.secretMessage">
                      <template #default="{ id }">
                        <SecretInput
                          :id="id"
                          v-model="secret"
                          autocomplete="off"
                          :disabled="submitting || expired"
                        />
                      </template>
                    </AppField>
                  </div>
                </template>
              </template>

              <template v-else-if="visibleChallenge.kind === 'secret'">
                <div v-if="visibleChallenge.echo" class="field" data-field="response">
                  <span class="field-label">{{ visibleChallenge.secretMessage || t("Response") }}</span>
                  <MiuixInput v-model="secret" :disabled="submitting || expired" />
                </div>
                <div v-else data-field="response">
                  <AppField :label="visibleChallenge.secretMessage || t('Response')">
                    <template #default="{ id }">
                      <SecretInput
                        :id="id"
                        v-model="secret"
                        autocomplete="off"
                        :disabled="submitting || expired"
                      />
                    </template>
                  </AppField>
                </div>
              </template>

              <div :class="styles.actions">
                <AppButton variant="primary" type="submit" :disabled="submitting || expired">
                  <AppSpinner v-if="submitting" />
                  {{ t("Submit") }}
                </AppButton>
              </div>
            </form>
          </template>
        </AppCard>
      </section>
    </div>

    <AppDialog v-model="qrOpen" :title="t('Auth URL')">
      <QRCode v-if="qrUrl !== ''" :value="qrUrl" />
      <CopyValue v-if="qrUrl !== ''" :value="qrUrl" :class="styles.qrCopy" />
    </AppDialog>
  </div>
</template>
