import { strComponent } from '@stufftr/ui/react';
import type { StrDisclosure as StrDisclosureElement } from '@stufftr/ui/web/disclosure';

const EVENTS = { onToggle: 'str-toggle' } as const;

/** Its children behind a header that opens and closes them */
export const StrDisclosure = /* @__PURE__ */ strComponent<StrDisclosureElement, typeof EVENTS>(
  'str-disclosure',
  () => import('@stufftr/ui/web/disclosure'),
  EVENTS
);
