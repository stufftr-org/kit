import { strComponent } from '@stufftr/ui/react';
import type { StrConfirmDialog as StrConfirmDialogElement } from '@stufftr/ui/web/confirm-dialog';

const EVENTS = { onConfirm: 'str-confirm', onCancel: 'str-cancel' } as const;

/** Asks before an action */
export const StrConfirmDialog = /* @__PURE__ */ strComponent<
  StrConfirmDialogElement,
  typeof EVENTS
>('str-confirm-dialog', () => import('@stufftr/ui/web/confirm-dialog'), EVENTS);
