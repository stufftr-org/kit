import { strComponent } from '@stufftr/ui/react';
import type { StrSnackbar as StrSnackbarElement } from '@stufftr/ui/web/snackbar';

const EVENTS = { onAction: 'action', onDismiss: 'dismiss' } as const;

/** A short message at the bottom of the screen, with an action */
export const StrSnackbar = /* @__PURE__ */ strComponent<StrSnackbarElement, typeof EVENTS>(
  'str-snackbar',
  () => import('@stufftr/ui/web/snackbar'),
  EVENTS
);
