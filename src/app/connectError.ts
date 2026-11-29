import { computed, ref, toValue, watchEffect, type ComputedRef, type MaybeRefOrGetter } from "vue";

import { serverConnectUrl } from "../api/config";
import {
  diagnoseConnection,
  isOpaqueNetworkError,
  isUnknownServiceError,
  type ConnectionDiagnosis,
} from "../lib/connectivity";
import { useI18n, type MessageKey } from "./i18n";

const DIAGNOSIS_MESSAGES: Record<ConnectionDiagnosis, MessageKey> = {
  "offline": "The browser is offline; check your network connection.",
  "cors-blocked":
    "The server is reachable, but the browser blocked the request: the server does not allow this origin (CORS).",
  "mixed-content":
    "The browser blocked the request: an HTTPS page cannot access an HTTP server. Open the dashboard over HTTP, or serve the API over HTTPS.",
  "mixed-content-or-unreachable":
    "The server is unreachable — or, if it is running, the browser blocked the HTTPS page from accessing the HTTP server; try opening the dashboard over HTTP.",
  "unreachable":
    "The server is unreachable; check that the address is correct and the service is running.",
};

export function useDiagnosedConnectError(
  message: MaybeRefOrGetter<string | null>,
  serverUrl: MaybeRefOrGetter<string>,
): ComputedRef<string | null> {
  const { t } = useI18n();
  const diagnosis = ref<ConnectionDiagnosis | null>(null);

  watchEffect((onCleanup) => {
    const currentMessage = toValue(message);
    const currentUrl = toValue(serverUrl);
    diagnosis.value = null;
    if (currentMessage === null || !isOpaqueNetworkError(currentMessage)) {
      return;
    }
    const controller = new AbortController();
    void diagnoseConnection(serverConnectUrl(currentUrl), controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        diagnosis.value = result;
      }
    });
    onCleanup(() => controller.abort());
  });

  return computed(() => {
    const currentMessage = toValue(message);
    if (currentMessage === null) {
      return null;
    }
    if (isUnknownServiceError(currentMessage)) {
      return `${currentMessage} — ${t("This is not a sing-box API service, or the path is incorrect.")}`;
    }
    return diagnosis.value === null
      ? currentMessage
      : `${currentMessage} — ${t(DIAGNOSIS_MESSAGES[diagnosis.value])}`;
  });
}
