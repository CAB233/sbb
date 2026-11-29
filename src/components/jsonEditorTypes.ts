import type { JsonSchemaRoot } from "./jsonSchemaCompletion";

export type JsonEditorSchema = JsonSchemaRoot;

export interface JsonEditorHandle {
  undo(): void;
  redo(): void;
  insertSymbol(text: string): void;
  replaceAll(text: string): void;
  isCompletionActive(): boolean;
}
