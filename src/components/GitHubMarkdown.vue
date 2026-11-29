<script setup lang="ts">
import { computed } from "vue";
import DOMPurify from "dompurify";
import MarkdownIt from "markdown-it";

import styles from "./GitHubMarkdown.module.css";

const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
});

const defaultLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet("target", "_blank");
  tokens[idx].attrSet("rel", "noreferrer");
  return defaultLinkOpen(tokens, idx, options, env, self);
};

const props = defineProps<{
  text: string;
}>();

const sanitizedHtml = computed(() =>
  DOMPurify.sanitize(md.render(props.text), {
    ADD_ATTR: ["target", "rel"],
  }),
);
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- Sanitized via DOMPurify with html:false markdown-it parser -->
  <div :class="styles.markdown" v-html="sanitizedHtml" />
</template>
