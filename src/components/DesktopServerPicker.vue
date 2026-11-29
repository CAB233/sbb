<script setup lang="ts">
import { computed } from "vue";

import { serverDisplayName, type ServersState } from "../api/config";
import { useI18n } from "../app/i18n";
import AppSelect, { type SelectOption } from "./ui/AppSelect.vue";
import styles from "./DesktopToolbar.module.css";

const props = defineProps<{
  serversState: ServersState;
  localServerId: string;
  activeId: string;
}>();

const emit = defineEmits<{
  select: [id: string];
}>();

const { t } = useI18n();

const options = computed<SelectOption<string>[]>(() => [
  { value: props.localServerId, label: t("This Computer") },
  ...props.serversState.servers.map((server) => ({
    value: server.id,
    label: serverDisplayName(server),
  })),
]);
</script>

<template>
  <span v-if="serversState.servers.length > 0" :class="styles.toolbarServer">
    <AppSelect
      :options="options"
      :model-value="activeId"
      @update:model-value="emit('select', $event)"
    />
  </span>
</template>
