import { strComponent } from '@stufftr/ui/react';
import type { StrPromptDialog as StrPromptDialogElement } from '@stufftr/ui/web/prompt-dialog';

const EVENTS = { onSubmit: 'str-submit', onCancel: 'str-cancel' } as const;

/** Asks for one value */
export const StrPromptDialog = /* @__PURE__ */ strComponent<StrPromptDialogElement, typeof EVENTS>(
  'str-prompt-dialog',
  () => import('@stufftr/ui/web/prompt-dialog'),
  EVENTS
);
