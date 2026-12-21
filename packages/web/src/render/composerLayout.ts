/**
 * How `<str-dashboard-composer>` lays out its panels by its own width (UI finding 6 on #691):
 * `wide` tree | element form | preview, `notebook` tree above the form | preview, `phone` one
 * panel at a time, with tabs.
 */

export type ComposerLayout = 'wide' | 'notebook' | 'phone';

/** Below this many rems: a phone's tabs */
export const PHONE_REMS = 40;
/** From this many rems: three columns */
export const WIDE_REMS = 64;

/** The layout for a width in rems */
export const layoutOf = (rems: number): ComposerLayout => {
  if (rems < PHONE_REMS) return 'phone';
  return rems < WIDE_REMS ? 'notebook' : 'wide';
};

/**
 * Calls `change` with the element's layout whenever its width crosses a step; returns how to
 * stop. Without ResizeObserver it never calls (the element keeps `wide`).
 */
export function followLayout(
  element: HTMLElement,
  change: (layout: ComposerLayout) => void
): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  const observer = new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? 0;
    if (width <= 0) return;
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    change(layoutOf(width / rem));
  });
  observer.observe(element);
  return () => observer.disconnect();
}
