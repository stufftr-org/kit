import { strComponent } from '@stufftr/ui/react';
import type { StrPopoverPanel as StrPopoverPanelElement } from '@stufftr/ui/web/popover-panel';

const EVENTS = { onClose: 'str-popover-panel-close' } as const;

/** A panel beside its button */
export const StrPopoverPanel = /* @__PURE__ */ strComponent<StrPopoverPanelElement, typeof EVENTS>(
  'str-popover-panel',
  () => import('@stufftr/ui/web/popover-panel'),
  EVENTS
);
