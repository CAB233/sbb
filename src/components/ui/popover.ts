import { nextTick, watch, onBeforeUnmount, type Ref } from "vue";

import { pushEscapeHandler } from "./overlay";

const VIEWPORT_MARGIN = 8;
const POPOVER_GAP = 6;

export function clampToViewport(position: number, size: number, viewport: number): number {
  return Math.max(VIEWPORT_MARGIN, Math.min(position, viewport - size - VIEWPORT_MARGIN));
}

export function useOutsideAndEscapeDismiss(
  elements: () => (HTMLElement | null | undefined)[],
  open: Ref<boolean>,
  onDismiss: () => void,
) {
  let cleanup: (() => void) | null = null;

  const stop = () => {
    cleanup?.();
    cleanup = null;
  };

  watch(
    open,
    (isOpen) => {
      stop();
      if (!isOpen) {
        return;
      }
      const removeEscape = pushEscapeHandler(onDismiss);
      const onPointerDown = (event: PointerEvent) => {
        const target = event.target as Node | null;
        if (!target) {
          return;
        }
        const inside = elements().some((el) => el != null && el.contains(target));
        if (!inside) {
          onDismiss();
        }
      };
      window.addEventListener("pointerdown", onPointerDown);
      cleanup = () => {
        removeEscape();
        window.removeEventListener("pointerdown", onPointerDown);
      };
    },
    { immediate: true },
  );

  onBeforeUnmount(stop);
}

export interface PopoverPositionOptions {
  alignEnd?: boolean;
  width?: "anchor" | "min-anchor";
}

export function usePopoverPosition(
  anchorRef: Ref<HTMLElement | null>,
  menuRef: Ref<HTMLElement | null>,
  open: Ref<boolean>,
  onDismiss: () => void,
  options?: PopoverPositionOptions,
) {
  const alignEnd = options?.alignEnd === true;
  const width = options?.width;
  let cleanup: (() => void) | null = null;

  const stop = () => {
    cleanup?.();
    cleanup = null;
  };

  const position = () => {
    const anchor = anchorRef.value;
    const menu = menuRef.value;
    if (!anchor || !menu) {
      return;
    }
    const anchorRect = anchor.getBoundingClientRect();
    if (width === "anchor") {
      menu.style.width = `${anchorRect.width}px`;
      menu.style.minWidth = `${anchorRect.width}px`;
    } else if (width === "min-anchor") {
      menu.style.minWidth = `${anchorRect.width}px`;
    }
    const menuRect = menu.getBoundingClientRect();
    const rightToLeft = getComputedStyle(anchor).direction === "rtl";
    const alignRightEdge = alignEnd !== rightToLeft;
    let left = alignRightEdge ? anchorRect.right - menuRect.width : anchorRect.left;
    left = clampToViewport(left, menuRect.width, window.innerWidth);
    let top = anchorRect.bottom + POPOVER_GAP;
    if (
      top + menuRect.height > window.innerHeight - VIEWPORT_MARGIN &&
      anchorRect.top - menuRect.height - POPOVER_GAP >= VIEWPORT_MARGIN
    ) {
      top = anchorRect.top - menuRect.height - POPOVER_GAP;
      menu.classList.add("open-up");
    } else {
      menu.classList.remove("open-up");
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  };

  watch(
    open,
    async (isOpen) => {
      stop();
      if (!isOpen) {
        return;
      }
      await nextTick();
      if (!open.value) {
        return;
      }
      position();
      const onScroll = (event: Event) => {
        const anchor = anchorRef.value;
        const menu = menuRef.value;
        if (!anchor || !menu) {
          return;
        }
        if (!(event.target instanceof Node) || menu.contains(event.target)) {
          return;
        }
        if (!event.target.contains(anchor)) {
          return;
        }
        onDismiss();
      };
      const onResize = () => position();
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onResize);
      cleanup = () => {
        window.removeEventListener("scroll", onScroll, true);
        window.removeEventListener("resize", onResize);
      };
    },
    { immediate: true },
  );

  onBeforeUnmount(stop);
}
