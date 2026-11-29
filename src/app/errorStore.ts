import { shallowReadonly, shallowRef, type ShallowRef } from "vue";

import { describeError } from "../api/stream";

let queue: string[] = [];
const currentError = shallowRef<string | null>(null);
const readonlyError = shallowReadonly(currentError);

function sync() {
  currentError.value = queue[0] ?? null;
}

export function showError(error: unknown): void {
  const message = describeError(error).message;
  if (queue.includes(message)) {
    return;
  }
  queue = [...queue, message];
  sync();
}

export function dismissError(): void {
  queue = queue.slice(1);
  sync();
}

export function useCurrentError(): Readonly<ShallowRef<string | null>> {
  return readonlyError;
}
