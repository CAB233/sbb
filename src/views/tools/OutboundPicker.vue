<script setup lang="ts">
import { computed, shallowRef } from "vue";

import { proxyDisplayType } from "../../api/format";
import { useStream } from "../../api/stream";
import { useApi } from "../../app/context";
import { useI18n } from "../../app/i18n";
import { AdaptiveModal, AppField, AppIcon, SearchInput } from "../../components/ui";
import styles from "../TailscaleView.module.css";

defineOptions({ inheritAttrs: false });

const selectedTag = defineModel<string>({ default: "" });

const { disabled = false } = defineProps<{
  disabled?: boolean;
}>();

const api = useApi();
const { t } = useI18n();
const outbounds = useStream(() => api.value.outbounds);

const open = shallowRef(false);
const search = shallowRef("");

const filteredOutbounds = computed(() => {
  const query = search.value.trim().toLowerCase();
  return outbounds.value.data.outbounds.filter(
    (outbound) =>
      query === "" ||
      outbound.tag.toLowerCase().includes(query) ||
      proxyDisplayType(outbound.type).toLowerCase().includes(query),
  );
});

function openPicker() {
  search.value = "";
  open.value = true;
}

function selectOutbound(value: string) {
  open.value = false;
  selectedTag.value = value;
}
</script>

<template>
  <AppField :label="t('Outbound')">
    <button
      type="button"
      class="select"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :disabled="disabled"
      @click="openPicker"
    >
      <span class="select-value">
        {{ selectedTag === "" ? t("Default") : selectedTag }}
      </span>
    </button>
  </AppField>

  <AdaptiveModal v-model="open" :title="t('Outbound')">
    <div :class="styles.pickerSearch">
      <SearchInput v-model="search" />
    </div>
    <div :class="styles.pickerList">
      <button type="button" class="peer-row" @click="selectOutbound('')">
        <span class="peer-name">{{ t("Default") }}</span>
        <span v-if="selectedTag === ''" class="badges">
          <AppIcon name="check" :size="14" />
        </span>
      </button>
      <button
        v-for="outbound in filteredOutbounds"
        :key="outbound.tag"
        type="button"
        class="peer-row"
        @click="selectOutbound(outbound.tag)"
      >
        <span class="peer-name">{{ outbound.tag }}</span>
        <span class="peer-address">
          {{ proxyDisplayType(outbound.type)
          }}{{ outbound.urlTestDelay > 0 ? ` · ${outbound.urlTestDelay}ms` : "" }}
        </span>
        <span v-if="selectedTag === outbound.tag" class="badges">
          <AppIcon name="check" :size="14" />
        </span>
      </button>
    </div>
  </AdaptiveModal>
</template>
