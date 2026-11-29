<script setup lang="ts">
import { AppSpinner } from "../../components/ui";
import styles from "../ProfileViews.module.css";

defineOptions({ inheritAttrs: false });
</script>

<template>
  <div :class="styles.profileEditor" class="loading-center">
    <AppSpinner />
  </div>
</template>

<style scoped>
.loading-center {
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
