<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { MiuixTabRow } from "miuix-vue";

import AppSelect from "./AppSelect.vue";
import styles from "./AdaptiveSegmented.module.css";

export interface SegmentedOption {
  value: string;
  label: string;
}

const props = withDefaults(
  defineProps<{
    options: SegmentedOption[];
    modelValue: string;
    contour?: boolean;
  }>(),
  {
    contour: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
  change: [value: string];
}>();

const containerRef = ref<HTMLDivElement | null>(null);
const measureRef = ref<HTMLDivElement | null>(null);
const fits = ref(true);

const tabLabels = computed(() => props.options.map((option) => option.label));

const selectedIndex = computed(() => {
  const idx = props.options.findIndex((option) => option.value === props.modelValue);
  return idx >= 0 ? idx : 0;
});

function updateFits() {
  const container = containerRef.value;
  const measure = measureRef.value;
  if (container && measure) {
    fits.value = measure.scrollWidth <= container.clientWidth;
  }
}

let observer: ResizeObserver | null = null;

onMounted(() => {
  updateFits();
  if (typeof ResizeObserver !== "undefined" && containerRef.value) {
    observer = new ResizeObserver(updateFits);
    observer.observe(containerRef.value);
  }
});

watch(
  () => props.options,
  async () => {
    await nextTick();
    updateFits();
  },
  { deep: true },
);

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
});

function selectValue(next: string) {
  if (next !== props.modelValue) {
    emit("update:modelValue", next);
    emit("change", next);
  }
}

function onTabSelect(index: number) {
  const option = props.options[index];
  if (option) {
    selectValue(option.value);
  }
}
</script>

<template>
  <div ref="containerRef" :class="styles.container">
    <div ref="measureRef" class="segmented-measure" aria-hidden="true">
      <div class="segmented" :class="styles.measureInner">
        <button
          v-for="option in options"
          :key="option.value"
          type="button"
          tabindex="-1"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <div v-if="fits" :class="styles.tabWrap">
      <MiuixTabRow
        :model-value="selectedIndex"
        :tabs="tabLabels"
        :contour="contour"
        @update:model-value="onTabSelect"
      />
    </div>
    <AppSelect
      v-else
      :options="options"
      :model-value="modelValue"
      @update:model-value="selectValue"
    />
  </div>
</template>
