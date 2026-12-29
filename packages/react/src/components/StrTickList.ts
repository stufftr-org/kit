import { strComponent } from '@stufftr/ui/react';
import type { StrTickList as StrTickListElement } from '@stufftr/ui/web/tick-list';

const EVENTS = { onChange: 'change' } as const;

/** Several of a few options */
export const StrTickList = /* @__PURE__ */ strComponent<StrTickListElement, typeof EVENTS>(
  'str-tick-list',
  () => import('@stufftr/ui/web/tick-list'),
  EVENTS
);
