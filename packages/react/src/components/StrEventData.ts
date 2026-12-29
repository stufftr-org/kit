import { strComponent } from '@stufftr/ui/react';
import type { StrEventData as StrEventDataElement } from '@stufftr/ui/web/event-data';

/** A Nostr event’s data: facts, tags and JSON */
export const StrEventData = /* @__PURE__ */ strComponent<StrEventDataElement>(
  'str-event-data',
  () => import('@stufftr/ui/web/event-data')
);
