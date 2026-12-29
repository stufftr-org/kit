import { strComponent } from '@stufftr/ui/react';
import type { StrReorder as StrReorderElement } from '@stufftr/ui/web/reorder';

const EVENTS = { onMove: 'str-move', onRemove: 'str-remove' } as const;

/** Moves one item of a list up or down, or removes it */
export const StrReorder = /* @__PURE__ */ strComponent<StrReorderElement, typeof EVENTS>(
  'str-reorder',
  () => import('@stufftr/ui/web/reorder'),
  EVENTS
);
