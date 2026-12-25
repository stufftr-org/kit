/**
 * Layouts by an element's own width (UI finding 6 on #691): `wide` (panels side by side),
 * `notebook` (fewer, stacked), `phone` (one panel at a time, with tabs). An editor picks what each
 * means: the spec field stands its tree and element form side by side, stacked or one at a time.
 */

export type WidthLayout = 'wide' | 'notebook' | 'phone';

/** Below this many rems: a phone's tabs */
export const PHONE_REMS = 40;
/** From this many rems: three columns */
export const WIDE_REMS = 64;

/** Where the layouts change, in rems: below `phone` a phone, below `wide` a notebook */
export interface WidthSteps {
  phone: number;
  wide: number;
}

/** The layout for a width in rems (by default a page's steps: 40 and 64) */
export const layoutOf = (
  rems: number,
  steps: WidthSteps = { phone: PHONE_REMS, wide: WIDE_REMS }
): WidthLayout => {
  if (rems < steps.phone) return 'phone';
  return rems < steps.wide ? 'notebook' : 'wide';
};

/**
 * Calls `change` with the element's layout whenever its width crosses a step (`steps`, else a
 * page's); returns how to stop. Without ResizeObserver it never calls (the element keeps `wide`).
 */
export function followLayout(
  element: HTMLElement,
  change: (layout: WidthLayout) => void,
  steps?: WidthSteps
): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  const observer = new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? 0;
    if (width <= 0) return;
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    change(layoutOf(width / rem, steps));
  });
  observer.observe(element);
  return () => observer.disconnect();
}
