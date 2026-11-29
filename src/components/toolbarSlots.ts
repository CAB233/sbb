import {
  computed,
  inject,
  provide,
  ref,
  toValue,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
} from "vue";

export interface ToolbarSlots {
  lead: ComputedRef<HTMLElement | null>;
  end: ComputedRef<HTMLElement | null>;
}

export const ToolbarSlotsKey: InjectionKey<ToolbarSlots> = Symbol("toolbarSlots");

const EMPTY_SLOTS: ToolbarSlots = {
  lead: computed(() => ref<HTMLElement | null>(null).value),
  end: computed(() => ref<HTMLElement | null>(null).value),
};

export function provideToolbarSlots(
  lead: MaybeRefOrGetter<HTMLElement | null>,
  end: MaybeRefOrGetter<HTMLElement | null>,
): ToolbarSlots {
  const slots: ToolbarSlots = {
    lead: computed(() => toValue(lead)),
    end: computed(() => toValue(end)),
  };
  provide(ToolbarSlotsKey, slots);
  return slots;
}

export function useToolbarSlots(): ToolbarSlots {
  return inject(ToolbarSlotsKey, EMPTY_SLOTS);
}
