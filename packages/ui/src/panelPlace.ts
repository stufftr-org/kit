/**
 * @stufftr/ui - Where a panel opens beside its button (a menu, a popover panel)
 *
 * Pure: rectangles in, the panel's place in the window out, for a panel placed against the
 * window (`position: fixed` or the top layer), so a card or a scrolling box around the button
 * doesn't cut it off. `<str-menu-button>` and `<str-popover-panel>` of `/web` use it.
 */

/** A button's rectangle in the window (a `DOMRect`) */
export interface PlaceRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PlaceSize {
  width: number;
  height: number;
}

/**
 * Which edge of the panel lines up with the button's: its left edge with the button's left
 * (`start`), its right edge with the button's right (`end`), or the one towards the larger
 * part of the window (`auto`)
 */
export type PanelAlign = 'start' | 'end' | 'auto';

/** The panel's place: offsets from the window's edges (px), and how tall it may get */
export interface PanelPlace {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  maxHeight: number;
}

/** Gap to the button and to the window's edges (px) */
const GAP = 4;
const EDGE = 8;

/**
 * The panel's place next to `button` in a window of `viewport`'s size: below the button, or
 * above it when the panel doesn't fit below and there's more room above (without the panel's
 * size: on the side with more room); as tall as the room on that side allows. With the panel's
 * width it is moved inside the window; without it, it is anchored at the button's edge.
 */
export function placePanel(
  button: PlaceRect,
  viewport: PlaceSize,
  options: { align?: PanelAlign; panel?: PlaceSize } = {}
): PanelPlace {
  const { align = 'end', panel } = options;
  const roomBelow = viewport.height - button.bottom;
  const roomAbove = button.top;
  const fitsBelow = panel !== undefined && panel.height <= roomBelow - GAP - EDGE;
  const below = fitsBelow || roomBelow >= roomAbove;
  const vertical = below
    ? { top: button.bottom + GAP }
    : { bottom: viewport.height - button.top + GAP };
  const maxHeight = Math.max(0, (below ? roomBelow : roomAbove) - GAP - EDGE);
  const start = align === 'start' || (align === 'auto' && button.right < viewport.width / 2);
  if (panel) {
    const wanted = start ? button.left : button.right - panel.width;
    const left = Math.max(EDGE, Math.min(wanted, viewport.width - EDGE - panel.width));
    return { ...vertical, left, maxHeight };
  }
  const horizontal = start
    ? { left: Math.max(EDGE, button.left) }
    : { right: Math.max(EDGE, viewport.width - button.right) };
  return { ...vertical, ...horizontal, maxHeight };
}

/** The place as inline CSS: `top: 54px; right: 20px; max-height: 734px` */
export const panelPlaceCss = (place: PanelPlace): string =>
  (['top', 'bottom', 'left', 'right'] as const)
    .flatMap((edge) => (place[edge] === undefined ? [] : [`${edge}: ${place[edge]}px`]))
    .concat(`max-height: ${place.maxHeight}px`)
    .join('; ');
