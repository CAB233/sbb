import { nextTick, toValue, watch, type MaybeRefOrGetter } from "vue";

import { pushEscapeHandler } from "./overlay";

const VIEWPORT_MARGIN = 8;
const POPOVER_GAP = 6;

export function clampToViewport(position: number, size: number, viewport: number): number {
  return Math.max(VIEWPORT_MARGIN, Math.min(position, viewport - size - VIEWPORT_MARGIN));
}

export function useOutsideAndEscapeDismiss(
  elements: () => (HTMLElement | null | undefined)[],
  open: MaybeRefOrGetter<boolean>,
  onDismiss: () => void,
): void {
  watch(
    () => toValue(open),
    (isOpen, _prev, onCleanup) => {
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
      onCleanup(() => {
        removeEscape();
        window.removeEventListener("pointerdown", onPointerDown);
      });
    },
    { immediate: true },
  );
}

export interface PopoverPositionOptions {
  alignEnd?: MaybeRefOrGetter<boolean>;
  width?: MaybeRefOrGetter<"anchor" | "min-anchor" | undefined>;
}

export function usePopoverPosition(
  anchorRef: MaybeRefOrGetter<HTMLElement | null>,
  menuRef: MaybeRefOrGetter<HTMLElement | null>,
  open: MaybeRefOrGetter<boolean>,
  onDismiss: () => void,
  options?: PopoverPositionOptions,
): void {
  const position = () => {
    const anchor = toValue(anchorRef);
    const menu = toValue(menuRef);
    if (!anchor || !menu) {
      return;
    }
    const alignEnd = toValue(options?.alignEnd) === true;
    const width = toValue(options?.width);
    const anchorRect = anchor.getBoundingClientRect();
    if (width === "anchor") {
      menu.style.width = `${anchorRect.width}px`;
      menu.style.minWidth = `${anchorRect.width}px`;
    } else if (width === "min-anchor") {
      menu.style.minWidth = `${anchorRect.width}px`;
    } else {
      menu.style.width = "";
      menu.style.minWidth = "";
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
    top = clampToViewport(top, menuRect.height, window.innerHeight);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  };

  watch(
    () => [toValue(open), toValue(options?.alignEnd), toValue(options?.width)] as const,
    async ([isOpen], _prev, onCleanup) => {
      let cancelled = false;
      let removeListeners: (() => void) | null = null;
      onCleanup(() => {
        cancelled = true;
        removeListeners?.();
        removeListeners = null;
      });
      if (!isOpen) {
        return;
      }
      await nextTick();
      if (cancelled || !toValue(open)) {
        return;
      }
      position();
      const onScroll = (event: Event) => {
        const anchor = toValue(anchorRef);
        const menu = toValue(menuRef);
        if (!anchor || !menu) {
          return;
        }
        if (!(event.target instanceof Node) || menu.contains(event.target)) {
          return;
        }
        if (!event.target.contains(anchor)) {
          return;
        }
        const rect = anchor.getBoundingClientRect();
        if (
          (rect.width === 0 && rect.height === 0) ||
          rect.bottom <= 0 ||
          rect.top >= window.innerHeight ||
          rect.right <= 0 ||
          rect.left >= window.innerWidth
        ) {
          onDismiss();
          return;
        }
        position();
      };
      const onResize = () => position();
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onResize);
      const menuEl = toValue(menuRef);
      let resizeObserver: ResizeObserver | null = null;
      if (menuEl && typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => position());
        resizeObserver.observe(menuEl);
      }
      removeListeners = () => {
        window.removeEventListener("scroll", onScroll, true);
        window.removeEventListener("resize", onResize);
        resizeObserver?.disconnect();
      };
    },
    { immediate: true },
  );
}
