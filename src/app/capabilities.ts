import { computed, inject, provide, toValue, type ComputedRef, type InjectionKey, type MaybeRefOrGetter } from "vue";

export const MIN_API_VERSION = {
  usbip: 2,
  openVpnAndOpenConnect: 3,
  taildrop: 4,
} as const;

export type Capability = keyof typeof MIN_API_VERSION;

export interface ServerCapabilities {
  ready: boolean;
  supports(capability: Capability): boolean;
}

export function makeCapabilities(apiVersion: number | null): ServerCapabilities {
  return {
    ready: apiVersion !== null,
    supports: (capability) => apiVersion !== null && apiVersion >= MIN_API_VERSION[capability],
  };
}

const DEFAULT_CAPABILITIES = computed(() => makeCapabilities(null));

export const CapabilitiesKey: InjectionKey<ComputedRef<ServerCapabilities>> =
  Symbol("capabilities");

export function provideCapabilities(
  capabilities: MaybeRefOrGetter<ServerCapabilities>,
): ComputedRef<ServerCapabilities> {
  const value = computed(() => toValue(capabilities));
  provide(CapabilitiesKey, value);
  return value;
}

export function useCapabilities(): ComputedRef<ServerCapabilities> {
  return inject(CapabilitiesKey, DEFAULT_CAPABILITIES);
}

export function useSupportsCapability(capability: Capability): ComputedRef<boolean> {
  const capabilities = useCapabilities();
  return computed(() => capabilities.value.supports(capability));
}
