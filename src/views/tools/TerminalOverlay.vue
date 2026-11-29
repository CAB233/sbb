<script setup lang="ts">
import type { SSHSessionOptions } from "../../lib/tailscaleSSH";
import styles from "../TerminalView.module.css";
import TerminalContainer from "./TerminalContainer.vue";

const { tag, initialSession } = defineProps<{
  tag: string;
  initialSession: SSHSessionOptions;
}>();

const emit = defineEmits<{
  close: [];
}>();
</script>

<template>
  <div :class="styles.terminalOverlay">
    <div class="page page-full terminal-page">
      <TerminalContainer
        :tag="tag"
        :initial-session="initialSession"
        closable
        @close="emit('close')"
      />
    </div>
  </div>
</template>
