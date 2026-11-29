<script setup lang="ts">
import { MiuixArrowPreference, MiuixCard, MiuixDivider, MiuixSmallTitle } from "miuix-vue";

import { formatDateTime } from "../../api/format";
import { navigate } from "../../app/context";
import { useI18n } from "../../app/i18n";
import { AppIcon } from "../../components/ui";
import crashStyles from "../CrashReportsView.module.css";

export interface ReportListItem {
  name: string;
  timestamp: number;
  isRead: boolean;
  path: string;
}

const { items, footerHint } = defineProps<{
  items: ReportListItem[];
  footerHint?: string;
}>();

const { t, language } = useI18n();
</script>

<template>
  <section class="miuix-section">
    <MiuixSmallTitle :text="t('Reports')" />
    <MiuixCard>
      <div v-if="items.length === 0" :class="crashStyles.emptyRow">
        {{ t("Empty") }}
      </div>
      <template v-else>
        <template v-for="(item, index) in items" :key="item.name">
          <MiuixDivider v-if="index > 0" />
          <MiuixArrowPreference
            :title="formatDateTime(item.timestamp, language)"
            :summary="t('Local')"
            @click="navigate(item.path)"
          >
            <template #start>
              <span :class="[crashStyles.reportDot, !item.isRead && crashStyles.unread]" />
            </template>
            <template #end>
              <span :class="crashStyles.reportOrigin">
                <AppIcon name="computer" :size="13" />
              </span>
            </template>
          </MiuixArrowPreference>
        </template>
      </template>
    </MiuixCard>
    <div v-if="footerHint" :class="['hint', crashStyles.sectionFooter]">
      {{ footerHint }}
    </div>
  </section>
</template>
