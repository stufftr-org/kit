import { strComponent } from '@stufftr/ui/react';
import type { StrSplitButton as StrSplitButtonElement } from '@stufftr/ui/web/split-button';

const EVENTS = { onPress: 'str-press' } as const;

/** An action with its options in a menu */
export const StrSplitButton = /* @__PURE__ */ strComponent<StrSplitButtonElement, typeof EVENTS>(
  'str-split-button',
  () => import('@stufftr/ui/web/split-button'),
  EVENTS
);
