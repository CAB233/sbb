export const HOVER_CLOSE_DELAY = 180;
export const GROUPS_SUBMENU = "\0groups";
export const PROFILES_SUBMENU = "\0profiles";

function numericStyleValue(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function alignCascadeToParent(root: HTMLElement | null, level: string): void {
  if (root === null) {
    return;
  }
  const parent = root.querySelector<HTMLElement>(
    `[data-tray-submenu-parent="${level}"][data-tray-submenu-active="true"]`,
  );
  const cascade = root.querySelector<HTMLElement>(`[data-tray-cascade-level="${level}"]`);
  if (parent === null || cascade === null) {
    return;
  }
  cascade.style.transform = "";
  const content = root.closest<HTMLElement>("[data-tray-content]");
  if (content === null) {
    return;
  }
  const contentBounds = content.getBoundingClientRect();
  const contentStyle = getComputedStyle(content);
  const minimumTop = contentBounds.top + numericStyleValue(contentStyle.paddingTop);
  const maximumBottom = contentBounds.bottom - numericStyleValue(contentStyle.paddingBottom);
  const cascadeBounds = cascade.getBoundingClientRect();
  const maximumTop = Math.max(minimumTop, maximumBottom - cascadeBounds.height);
  const targetTop = Math.min(
    Math.max(parent.getBoundingClientRect().top, minimumTop),
    maximumTop,
  );
  cascade.style.transform = `translateY(${Math.round(targetTop - cascadeBounds.top)}px)`;
}
