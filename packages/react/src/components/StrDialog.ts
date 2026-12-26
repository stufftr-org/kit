import { strComponent } from '@stufftr/ui/react';
import type { StrDialog as StrDialogElement } from '@stufftr/ui/web/dialog';

const EVENTS = { onClose: 'close' } as const;

/** A dialog with a title, Close and its children */
export const StrDialog = /* @__PURE__ */ strComponent<StrDialogElement, typeof EVENTS>(
  'str-dialog',
  () => import('@stufftr/ui/web/dialog'),
  EVENTS
);
