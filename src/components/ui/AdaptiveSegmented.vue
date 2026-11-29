<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { MiuixTabRow } from "miuix-vue";

import AppSelect from "./AppSelect.vue";
import styles from "./AdaptiveSegmented.module.css";

export interface SegmentedOption {
  value: string;
  label: string;
}

const { options, contour = true } = defineProps<{
  options: SegmentedOption[];
  contour?: boolean;
}>();

const model = defineModel<string>({ required: true });

const emit = defineEmits<{
  change: [value: string];
}>();

const containerRef = useTemplateRef<HTMLDivElement>("container");
const measureRef = useTemplateRef<HTMLDivElement>("measure");
const fits = shallowRef(true);

const tabLabels = computed(() => options.map((option) => option.label));

const selectedIndex = computed(() => {
  const idx = options.findIndex((option) => option.value === model.value);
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

watch(tabLabels, updateFits, { flush: "post" });

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
});

function selectValue(next: string) {
  if (next !== model.value) {
    model.value = next;
    emit("change", next);
  }
}

function onTabSelect(index: number) {
  const option = options[index];
  if (option) {
    selectValue(option.value);
  }
}
</script>

<template>
  <div ref="container" :class="styles.container">
    <div ref="measure" class="segmented-measure" aria-hidden="true">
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
      :model-value="model"
      @update:model-value="selectValue"
    />
  </div>
</template>
