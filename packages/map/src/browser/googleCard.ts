/**
 * @stufftr/map/browser - Google's card of a place (`itemCardUrl`) at any width
 *
 * Google leaves the name, rating and number of reviews out of an embed narrower than its default
 * size, so the frame is drawn at that size and scaled down to the space it has.
 */

const WIDTH = 600;
const HEIGHT = 450;

const fitted = new WeakSet<Element>();

/** For the `ref` of the element holding only the card's iframe: keeps the iframe scaled to it */
export function fitGoogleCard(holder?: Element | null): void {
  const frame = holder?.querySelector('iframe');
  if (!(holder instanceof HTMLElement) || !frame || fitted.has(holder)) return;
  fitted.add(holder);
  Object.assign(holder.style, { overflow: 'hidden', maxWidth: `${WIDTH}px` });
  Object.assign(frame.style, {
    display: 'block',
    width: `${WIDTH}px`,
    height: `${HEIGHT}px`,
    border: '0',
    transformOrigin: '0 0',
  });
  // It ends with the element: nothing else holds the observer
  new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? 0;
    // Not laid out yet
    if (width === 0) return;
    const scale = Math.min(1, width / WIDTH);
    frame.style.transform = `scale(${scale})`;
    holder.style.height = `${HEIGHT * scale}px`;
  }).observe(holder);
}
