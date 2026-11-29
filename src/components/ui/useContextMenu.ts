import {
  computed,
  onScopeDispose,
  shallowReadonly,
  shallowRef,
  type ComputedRef,
  type ShallowRef,
} from "vue";

const LONG_PRESS_DELAY = 500;
const LONG_PRESS_MOVE_LIMIT = 10;

export interface ContextMenuPoint {
  x: number;
  y: number;
}

export interface ContextMenuTriggerAttrs {
  onContextmenu: (event: MouseEvent) => void;
  onPointerdown: (event: PointerEvent) => void;
  onPointermove: (event: PointerEvent) => void;
  onPointerup: () => void;
  onPointercancel: () => void;
  onClickCapture: (event: MouseEvent) => void;
}

export interface UseContextMenuReturn {
  point: Readonly<ShallowRef<ContextMenuPoint | null>>;
  open: ComputedRef<boolean>;
  openAt: (x: number, y: number) => void;
  close: () => void;
  triggerAttrs: ContextMenuTriggerAttrs;
}

export function useContextMenu(): UseContextMenuReturn {
  const point = shallowRef<ContextMenuPoint | null>(null);
  const open = computed(() => point.value !== null);

  let press: { timer: number; x: number; y: number } | null = null;
  let openedByPress = false;

  const cancelLongPress = () => {
    if (press !== null) {
      window.clearTimeout(press.timer);
      press = null;
    }
  };

  onScopeDispose(cancelLongPress);

  const openAt = (x: number, y: number) => {
    point.value = { x, y };
  };

  const close = () => {
    point.value = null;
  };

  const triggerAttrs: ContextMenuTriggerAttrs = {
    onContextmenu: (event: MouseEvent) => {
      event.preventDefault();
      cancelLongPress();
      openAt(event.clientX, event.clientY);
    },
    onPointerdown: (event: PointerEvent) => {
      openedByPress = false;
      cancelLongPress();
      if (event.pointerType === "mouse") {
        return;
      }
      const x = event.clientX;
      const y = event.clientY;
      press = {
        x,
        y,
        timer: window.setTimeout(() => {
          press = null;
          openedByPress = true;
          openAt(x, y);
        }, LONG_PRESS_DELAY),
      };
    },
    onPointermove: (event: PointerEvent) => {
      if (
        press !== null &&
        (Math.abs(event.clientX - press.x) > LONG_PRESS_MOVE_LIMIT ||
          Math.abs(event.clientY - press.y) > LONG_PRESS_MOVE_LIMIT)
      ) {
        cancelLongPress();
      }
    },
    onPointerup: cancelLongPress,
    onPointercancel: cancelLongPress,
    onClickCapture: (event: MouseEvent) => {
      if (openedByPress) {
        openedByPress = false;
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };

  return {
    point: shallowReadonly(point),
    open,
    openAt,
    close,
    triggerAttrs,
  };
}
