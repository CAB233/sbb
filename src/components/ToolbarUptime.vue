<script setup lang="ts">
import { formatUptime } from "../api/format";
import { useApi, useNow } from "../app/context";
import { useUnaryOnce } from "../app/hooks";
import styles from "./DesktopToolbar.module.css";

const api = useApi();
const now = useNow();
const startedAt = useUnaryOnce(() => api.value.getStartedAt());
</script>

<template>
  <span v-if="startedAt !== null" :class="styles.toolbarUptime">
    {{ formatUptime(startedAt, now) }}
  </span>
</template>
