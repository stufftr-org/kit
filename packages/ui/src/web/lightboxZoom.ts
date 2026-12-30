/** Zooming and dragging a photo of <str-lightbox>: pinch, wheel, double click or tap, buttons */

import Panzoom, { type PanzoomObject } from '@panzoom/panzoom/dist/panzoom.es.js';

const MAX_SCALE = 6;
/** What a double click zooms to */
const CLOSER = 2.5;
/** Two clicks this close in time (ms) and place (px) are a double one, also with a finger */
const DOUBLE_MS = 300;
const DOUBLE_PX = 30;

export interface PhotoZoom {
  zoomIn: () => void;
  zoomOut: () => void;
  wheel: (event: WheelEvent) => void;
  /** A click or tap on the photo: the second one zooms there, or back */
  click: (event: MouseEvent) => void;
  destroy: () => void;
}

/** `photo` must be in the page, alone in an element of its size */
export function photoZoom(photo: HTMLElement): PhotoZoom {
  const zoom: PanzoomObject = Panzoom(photo, {
    maxScale: MAX_SCALE,
    minScale: 1,
    contain: 'outside',
    cursor: 'zoom-in',
    // Around it is the dimmed page: a zoomed photo may cover it
    overflow: 'visible',
    panOnlyWhenZoomed: true,
  });
  let last: MouseEvent | undefined;
  return {
    zoomIn: () => void zoom.zoomIn(),
    zoomOut: () => void zoom.zoomOut(),
    wheel: (event) => void zoom.zoomWithWheel(event),
    click: (event) => {
      const isDouble =
        !!last &&
        event.timeStamp - last.timeStamp < DOUBLE_MS &&
        Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) < DOUBLE_PX;
      last = isDouble ? undefined : event;
      if (!isDouble) return;
      if (zoom.getScale() > 1) zoom.reset();
      else zoom.zoomToPoint(CLOSER, event, { animate: true });
    },
    destroy: () => zoom.destroy(),
  };
}

export const isLargest = (scale: number): boolean => scale >= MAX_SCALE;
