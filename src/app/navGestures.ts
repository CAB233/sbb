import {
  shallowReadonly,
  shallowRef,
  toValue,
  watchEffect,
  type MaybeRefOrGetter,
  type ShallowRef,
} from "vue";

import type { NavDestination } from "./router";

export type NavStep = -1 | 1;
export type PagerPeekSide = "left" | "right";
export type PagerSwipePhase =
  | "idle"
  | "dragging"
  | "settling-cancel"
  | "settling-commit"
  | "awaiting-route";

const DEFAULT_WHEEL_THRESHOLD_PX = 40;
const DEFAULT_WHEEL_COOLDOWN_MS = 180;
const DEFAULT_WHEEL_RESET_MS = 160;
const WHEEL_LINE_PX = 40;
const WHEEL_PAGE_PX = 120;

const DEFAULT_EDGE_GUARD_PX = 20;
const DEFAULT_LOCK_DISTANCE_PX = 10;
const DEFAULT_COMMIT_RATIO = 0.28;
const DEFAULT_MAX_COMMIT_DISTANCE_PX = 110;
const DEFAULT_FLICK_MIN_DISTANCE_PX = 32;
const DEFAULT_FLICK_VELOCITY_PX_PER_MS = 0.35;
const HORIZONTAL_LOCK_RATIO = 1.2;
const SETTLE_FALLBACK_MS = 300;
const AWAIT_ROUTE_TIMEOUT_MS = 120;

const WHEEL_IGNORE_SELECTOR = ".menu, [role='menu'], [role='dialog']";
const SWIPE_IGNORE_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [contenteditable=''], [role='slider'], [role='menu'], [role='dialog'], [data-swipe-nav-ignore], .menu";

export function stepNavDestination(
  destinations: readonly NavDestination[],
  step: NavStep,
): NavDestination | null {
  if (destinations.length <= 1) {
    return null;
  }
  const activeIndex = destinations.findIndex((item) => item.active);
  if (activeIndex < 0) {
    return null;
  }
  const nextIndex = (activeIndex + step + destinations.length) % destinations.length;
  return destinations[nextIndex] ?? null;
}

export function normalizeWheelDeltaY(
  event: Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode">,
): number {
  if (event.deltaY === 0 || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
    return 0;
  }
  switch (event.deltaMode) {
    case 1:
      return event.deltaY * WHEEL_LINE_PX;
    case 2:
      return event.deltaY * WHEEL_PAGE_PX;
    default:
      return event.deltaY;
  }
}

function hasOpenScrim(): boolean {
  return typeof document !== "undefined" && document.documentElement.hasAttribute("data-scrim");
}

function isRtlDocument(): boolean {
  return typeof document !== "undefined" && document.documentElement.dir === "rtl";
}

function isHorizontallyScrollable(element: Element): boolean {
  if (element.scrollWidth <= element.clientWidth + 1) {
    return false;
  }
  const overflowX = getComputedStyle(element).overflowX;
  return overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay";
}

function shouldIgnoreSwipeTarget(target: EventTarget | null, container: HTMLElement): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  if (target.closest(SWIPE_IGNORE_SELECTOR) !== null) {
    return true;
  }
  let node: Element | null = target;
  while (node !== null && node !== container) {
    if (isHorizontallyScrollable(node)) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

function stepForPeekSide(side: PagerPeekSide, isRtl: boolean): NavStep {
  return ((side === "right" ? 1 : -1) * (isRtl ? -1 : 1)) as NavStep;
}

export interface UseWheelNavigationOptions {
  enabled?: MaybeRefOrGetter<boolean>;
  threshold?: number;
  cooldownMs?: number;
  resetMs?: number;
  onStep: (step: NavStep) => void;
}

export function useWheelNavigation(
  target: MaybeRefOrGetter<HTMLElement | null>,
  options: UseWheelNavigationOptions,
): void {
  const {
    enabled = true,
    threshold = DEFAULT_WHEEL_THRESHOLD_PX,
    cooldownMs = DEFAULT_WHEEL_COOLDOWN_MS,
    resetMs = DEFAULT_WHEEL_RESET_MS,
    onStep,
  } = options;

  let accumulated = 0;
  let lastEventTime = 0;
  let lastTriggerTime = -Infinity;

  watchEffect((onCleanup) => {
    const el = toValue(target);
    const isEnabled = toValue(enabled);
    accumulated = 0;
    if (!el || !isEnabled) {
      return;
    }

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || hasOpenScrim()) {
        return;
      }
      if (event.target instanceof Element && event.target.closest(WHEEL_IGNORE_SELECTOR) !== null) {
        return;
      }

      const delta = normalizeWheelDeltaY(event);
      if (delta === 0) {
        return;
      }

      event.preventDefault();

      const now = performance.now();
      if (now - lastTriggerTime < cooldownMs) {
        accumulated = 0;
        lastEventTime = now;
        return;
      }

      if (now - lastEventTime > resetMs) {
        accumulated = 0;
      }
      if (accumulated !== 0 && Math.sign(accumulated) !== Math.sign(delta)) {
        accumulated = 0;
      }

      lastEventTime = now;
      accumulated += delta;

      if (Math.abs(accumulated) >= threshold) {
        const step: NavStep = accumulated > 0 ? 1 : -1;
        accumulated = 0;
        lastTriggerTime = now;
        onStep(step);
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    onCleanup(() => {
      el.removeEventListener("wheel", onWheel);
      accumulated = 0;
    });
  });
}

export interface UseSwipeNavigationOptions {
  enabled?: MaybeRefOrGetter<boolean>;
  track?: MaybeRefOrGetter<HTMLElement | null>;
  edgeGuardPx?: number;
  lockDistancePx?: number;
  commitRatio?: number;
  maxCommitDistancePx?: number;
  flickMinDistancePx?: number;
  flickVelocityPxPerMs?: number;
  onCommit: (step: NavStep) => void;
}

export interface UseSwipeNavigationReturn {
  phase: Readonly<ShallowRef<PagerSwipePhase>>;
  offsetPx: Readonly<ShallowRef<number>>;
  peekSide: Readonly<ShallowRef<PagerPeekSide | null>>;
  peekStep: Readonly<ShallowRef<NavStep | null>>;
  acknowledgeNavigation: () => void;
  reset: () => void;
}

export function useSwipeNavigation(
  target: MaybeRefOrGetter<HTMLElement | null>,
  options: UseSwipeNavigationOptions,
): UseSwipeNavigationReturn {
  const {
    enabled = true,
    track,
    edgeGuardPx = DEFAULT_EDGE_GUARD_PX,
    lockDistancePx = DEFAULT_LOCK_DISTANCE_PX,
    commitRatio = DEFAULT_COMMIT_RATIO,
    maxCommitDistancePx = DEFAULT_MAX_COMMIT_DISTANCE_PX,
    flickMinDistancePx = DEFAULT_FLICK_MIN_DISTANCE_PX,
    flickVelocityPxPerMs = DEFAULT_FLICK_VELOCITY_PX_PER_MS,
    onCommit,
  } = options;

  const phase = shallowRef<PagerSwipePhase>("idle");
  const offsetPx = shallowRef(0);
  const peekSide = shallowRef<PagerPeekSide | null>(null);
  const peekStep = shallowRef<NavStep | null>(null);

  let settleTimer: number | null = null;
  let awaitRouteTimer: number | null = null;
  let pendingCommitStep: NavStep | null = null;

  const clearTimers = () => {
    if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
      settleTimer = null;
    }
    if (awaitRouteTimer !== null) {
      window.clearTimeout(awaitRouteTimer);
      awaitRouteTimer = null;
    }
  };

  const reset = () => {
    clearTimers();
    pendingCommitStep = null;
    phase.value = "idle";
    offsetPx.value = 0;
    peekSide.value = null;
    peekStep.value = null;
  };

  const settleCancel = () => {
    clearTimers();
    pendingCommitStep = null;
    if (phase.value === "idle" && offsetPx.value === 0) {
      peekSide.value = null;
      peekStep.value = null;
      return;
    }
    if (Math.abs(offsetPx.value) < 1) {
      reset();
      return;
    }
    phase.value = "settling-cancel";
    offsetPx.value = 0;
    settleTimer = window.setTimeout(() => {
      settleTimer = null;
      if (phase.value === "settling-cancel") {
        reset();
      }
    }, SETTLE_FALLBACK_MS);
  };

  const completeCommit = () => {
    clearTimers();
    const step = pendingCommitStep;
    pendingCommitStep = null;
    if (step === null) {
      reset();
      return;
    }
    phase.value = "awaiting-route";
    // If navigation is blocked (e.g. by a guard), gracefully slide back instead of sticking.
    awaitRouteTimer = window.setTimeout(() => {
      awaitRouteTimer = null;
      if (phase.value === "awaiting-route") {
        settleCancel();
      }
    }, AWAIT_ROUTE_TIMEOUT_MS);
    onCommit(step);
  };

  const acknowledgeNavigation = () => {
    reset();
  };

  watchEffect((onCleanup) => {
    const el = toValue(target);
    const trackEl = track ? toValue(track) : null;
    const isEnabled = toValue(enabled);
    if (!el || !isEnabled) {
      reset();
      return;
    }

    let active = false;
    let lock: "none" | "horizontal" | "vertical" = "none";
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let prevX = 0;
    let prevTime = 0;
    let recentVx = 0;
    let startTime = 0;
    let viewportWidth = 0;

    const readViewportWidth = () => Math.max(1, el.clientWidth || window.innerWidth);

    const updatePeekForDelta = (dx: number) => {
      if (dx === 0) {
        return;
      }
      const nextSide: PagerPeekSide = dx < 0 ? "right" : "left";
      peekSide.value = nextSide;
      peekStep.value = stepForPeekSide(nextSide, isRtlDocument());
    };

    const onTouchStart = (event: TouchEvent) => {
      if (phase.value === "settling-commit" || phase.value === "awaiting-route") {
        return;
      }
      active = false;
      lock = "none";
      if (event.touches.length !== 1 || hasOpenScrim()) {
        return;
      }
      const touch = event.touches[0];
      if (!touch) {
        return;
      }
      if (touch.clientX < edgeGuardPx || touch.clientX > window.innerWidth - edgeGuardPx) {
        return;
      }
      if (shouldIgnoreSwipeTarget(event.target, el)) {
        return;
      }
      if (phase.value === "settling-cancel") {
        reset();
      }
      const now = performance.now();
      active = true;
      startX = touch.clientX;
      startY = touch.clientY;
      lastX = touch.clientX;
      prevX = touch.clientX;
      prevTime = now;
      recentVx = 0;
      startTime = now;
      viewportWidth = readViewportWidth();
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!active) {
        return;
      }
      if (event.touches.length !== 1) {
        active = false;
        lock = "vertical";
        settleCancel();
        return;
      }
      const touch = event.touches[0];
      if (!touch) {
        return;
      }

      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (lock === "none") {
        if (hasOpenScrim() || document.querySelector(".menu.context-menu") !== null) {
          active = false;
          lock = "vertical";
          return;
        }
        if (Math.abs(dx) < lockDistancePx && Math.abs(dy) < lockDistancePx) {
          return;
        }
        if (Math.abs(dx) > Math.abs(dy) * HORIZONTAL_LOCK_RATIO) {
          lock = "horizontal";
          phase.value = "dragging";
        } else {
          lock = "vertical";
          active = false;
          return;
        }
      }

      if (lock === "horizontal") {
        if (event.cancelable) {
          event.preventDefault();
        }
        const now = performance.now();
        const dt = now - prevTime;
        if (dt > 0) {
          recentVx = (touch.clientX - prevX) / dt;
          prevX = touch.clientX;
          prevTime = now;
        }
        lastX = touch.clientX;
        const clamped = Math.max(-viewportWidth, Math.min(viewportWidth, dx));
        offsetPx.value = clamped;
        updatePeekForDelta(clamped);
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (!active) {
        return;
      }
      const wasHorizontal = lock === "horizontal";
      active = false;
      lock = "none";

      if (!wasHorizontal) {
        return;
      }

      const now = performance.now();
      const finalX = event.changedTouches[0]?.clientX ?? lastX;
      const rawDx = finalX - startX;
      const dx = Math.max(-viewportWidth, Math.min(viewportWidth, rawDx));

      if (dx === 0) {
        settleCancel();
        return;
      }

      updatePeekForDelta(dx);

      const overallVx = dx / Math.max(1, now - startTime);
      const velocity = Math.abs(recentVx) > 0 ? recentVx : overallVx;
      const sameDirectionFlick =
        Math.abs(dx) >= flickMinDistancePx &&
        Math.abs(velocity) >= flickVelocityPxPerMs &&
        Math.sign(velocity) === Math.sign(dx);
      const oppositeFlick =
        Math.abs(velocity) >= flickVelocityPxPerMs && Math.sign(velocity) !== Math.sign(dx);
      const commitDistance = Math.min(viewportWidth * commitRatio, maxCommitDistancePx);
      const shouldCommit = sameDirectionFlick || (Math.abs(dx) >= commitDistance && !oppositeFlick);

      if (!shouldCommit) {
        settleCancel();
        return;
      }

      const side: PagerPeekSide = dx < 0 ? "right" : "left";
      const targetOffset = side === "right" ? -viewportWidth : viewportWidth;
      pendingCommitStep = stepForPeekSide(side, isRtlDocument());

      if (Math.abs(targetOffset - offsetPx.value) < 1) {
        offsetPx.value = targetOffset;
        completeCommit();
        return;
      }

      clearTimers();
      phase.value = "settling-commit";
      offsetPx.value = targetOffset;
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        if (phase.value === "settling-commit") {
          completeCommit();
        }
      }, SETTLE_FALLBACK_MS);
    };

    const onTouchCancel = () => {
      if (!active) {
        return;
      }
      active = false;
      lock = "none";
      settleCancel();
    };

    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.propertyName !== "transform") {
        return;
      }
      if (trackEl !== null && event.target !== trackEl) {
        return;
      }
      if (phase.value === "settling-cancel") {
        reset();
      } else if (phase.value === "settling-commit") {
        completeCommit();
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchCancel, { passive: true });
    const transitionHost = trackEl ?? el;
    transitionHost.addEventListener("transitionend", onTransitionEnd);

    onCleanup(() => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchCancel);
      transitionHost.removeEventListener("transitionend", onTransitionEnd);
      reset();
    });
  });

  return {
    phase: shallowReadonly(phase),
    offsetPx: shallowReadonly(offsetPx),
    peekSide: shallowReadonly(peekSide),
    peekStep: shallowReadonly(peekStep),
    acknowledgeNavigation,
    reset,
  };
}
