import { strComponent } from '@stufftr/ui/react';
import type { StrRemovableChip as StrRemovableChipElement } from '@stufftr/ui/web/removable-chip';

const EVENTS = { onRemove: 'str-remove' } as const;

/** A chip the reader can remove */
export const StrRemovableChip = /* @__PURE__ */ strComponent<
  StrRemovableChipElement,
  typeof EVENTS
>('str-removable-chip', () => import('@stufftr/ui/web/removable-chip'), EVENTS);
