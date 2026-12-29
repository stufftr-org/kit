import { strComponent } from '@stufftr/ui/react';
import type { StrDialogButton as StrDialogButtonElement } from '@stufftr/ui/web/dialog-button';

const EVENTS = { onOpen: 'str-open', onClose: 'close' } as const;

/** A button that opens its children in a dialog */
export const StrDialogButton = /* @__PURE__ */ strComponent<StrDialogButtonElement, typeof EVENTS>(
  'str-dialog-button',
  () => import('@stufftr/ui/web/dialog-button'),
  EVENTS
);
