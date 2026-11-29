<script lang="ts">
export type { JsonEditorHandle, JsonEditorSchema } from "./jsonEditorTypes";
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionStatus,
  startCompletion,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  redo,
  redoDepth,
  undo,
  undoDepth,
} from "@codemirror/commands";
import {
  bracketMatching,
  HighlightStyle,
  LanguageSupport,
  syntaxHighlighting,
} from "@codemirror/language";
import { search, searchKeymap } from "@codemirror/search";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { json5Language } from "codemirror-json5";

import {
  jsonSchemaCompletionSource,
  jsonTypingAssist,
  shouldAutoOpenCompletion,
} from "./jsonSchemaCompletion";
import type { JsonEditorHandle, JsonEditorSchema } from "./jsonEditorTypes";

const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "var(--text-md)",
    color: "var(--m-color-on-background, var(--text))",
    backgroundColor: "var(--m-color-surface, var(--surface))",
    border: "1px solid var(--m-color-divider-line, var(--border))",
    borderRadius: "var(--m-radius-md, var(--radius-card))",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    lineHeight: "1.35",
    borderRadius: "var(--m-radius-md, var(--radius-card))",
  },
  ".cm-content": {
    caretColor: "var(--m-color-primary, var(--accent))",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--m-color-primary, var(--accent))",
  },
  ".cm-gutters": {
    color: "var(--m-color-on-surface-variant-actions, var(--text-faint))",
    backgroundColor: "var(--m-color-surface, var(--surface))",
    border: "none",
    borderStartStartRadius: "var(--m-radius-md, var(--radius-card))",
    borderEndStartRadius: "var(--m-radius-md, var(--radius-card))",
  },
  ".cm-matchingBracket": {
    backgroundColor: "var(--highlight)",
  },
  ".cm-searchMatch": {
    backgroundColor: "var(--medium-soft)",
    outline: "1px solid var(--medium)",
  },
  ".cm-searchMatch-selected": {
    backgroundColor: "var(--m-color-tertiary-container, var(--accent-soft))",
  },
  ".cm-panels": {
    color: "var(--m-color-on-surface-container, var(--text))",
    backgroundColor: "var(--m-color-surface-container, var(--card))",
  },
  ".cm-panels-top": {
    borderBottom: "1px solid var(--m-color-divider-line, var(--border))",
  },
  ".cm-panel.cm-search": {
    fontFamily: "var(--font-sans)",
    fontSize: "var(--text-sm)",
  },
  ".cm-textfield": {
    color: "var(--m-color-on-background, var(--text))",
    backgroundColor: "var(--m-color-secondary-container, var(--inset))",
    border: "1px solid var(--m-color-divider-line, var(--border))",
    borderRadius: "var(--radius-sm)",
  },
  ".cm-button": {
    color: "var(--m-color-on-secondary-variant, var(--text))",
    backgroundImage: "none",
    backgroundColor: "var(--m-color-secondary-variant, var(--hover))",
    border: "1px solid var(--m-color-divider-line, var(--border))",
    borderRadius: "var(--radius-sm)",
  },
  ".cm-tooltip": {
    color: "var(--m-color-on-surface-container, var(--text))",
    backgroundColor: "var(--m-color-surface-container, var(--card))",
    border: "1px solid var(--m-color-divider-line, var(--border))",
    borderRadius: "var(--radius-control)",
    boxShadow: "var(--shadow-overlay)",
    maxWidth: "40em",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    color: "var(--m-color-on-tertiary-container, var(--text))",
    backgroundColor: "var(--m-color-tertiary-container, var(--accent-soft))",
  },
  ".cm-tooltip .cm-completionMatchedText": {
    color: "var(--m-color-primary, var(--info))",
    textDecoration: "none",
  },
});

const jsonHighlight = HighlightStyle.define([
  { tag: tags.propertyName, color: "var(--info)" },
  { tag: tags.string, color: "var(--good)" },
  { tag: tags.number, color: "var(--medium)" },
  { tag: [tags.bool, tags.null], color: "var(--bad)" },
  { tag: tags.comment, color: "var(--text-faint)" },
  { tag: tags.invalid, color: "var(--danger)" },
]);

const props = withDefaults(
  defineProps<{
    initialValue: string;
    readOnly?: boolean;
    schema?: JsonEditorSchema | null;
  }>(),
  {
    readOnly: false,
    schema: null,
  },
);

const emit = defineEmits<{
  change: [value: string, canUndo: boolean, canRedo: boolean];
  save: [];
  completionOpenChange: [open: boolean];
}>();

const containerRef = ref<HTMLDivElement | null>(null);
let view: EditorView | null = null;

onMounted(() => {
  if (!containerRef.value) {
    return;
  }
  let completionOpen = false;
  const completionSource = jsonSchemaCompletionSource(() => props.schema ?? null);
  const created = new EditorView({
    parent: containerRef.value,
    state: EditorState.create({
      doc: props.initialValue,
      extensions: [
        lineNumbers(),
        history(),
        bracketMatching(),
        json5Language.data.of({ closeBrackets: { brackets: ["[", "{", '"'] } }),
        new LanguageSupport(json5Language),
        syntaxHighlighting(jsonHighlight),
        autocompletion(),
        closeBrackets(),
        jsonTypingAssist,
        json5Language.data.of({
          autocomplete: completionSource,
        }),
        search({ top: true }),
        keymap.of([
          {
            key: "Mod-s",
            run: () => {
              emit("save");
              return true;
            },
          },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
        ]),
        editorTheme,
        props.readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : [],
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            emit(
              "change",
              update.state.doc.toString(),
              undoDepth(update.state) > 0,
              redoDepth(update.state) > 0,
            );
          }
          const open = completionStatus(update.state) === "active";
          if (open !== completionOpen) {
            completionOpen = open;
            emit("completionOpenChange", open);
          }
          if (
            update.docChanged &&
            update.transactions.some((tr) => shouldAutoOpenCompletion(tr, completionSource))
          ) {
            queueMicrotask(() => {
              if (view === created) {
                startCompletion(created);
              }
            });
          }
        }),
      ],
    }),
  });
  view = created;
});

onBeforeUnmount(() => {
  view?.destroy();
  view = null;
});

defineExpose<JsonEditorHandle>({
  undo: () => {
    if (view !== null) {
      undo(view);
      view.focus();
    }
  },
  redo: () => {
    if (view !== null) {
      redo(view);
      view.focus();
    }
  },
  insertSymbol: (text: string) => {
    if (view !== null) {
      view.dispatch(view.state.replaceSelection(text));
      view.focus();
    }
  },
  replaceAll: (text: string) => {
    if (view !== null) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    }
  },
  isCompletionActive: () => view !== null && completionStatus(view.state) === "active",
});
</script>

<template>
  <div ref="containerRef" />
</template>
