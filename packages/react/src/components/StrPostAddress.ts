import { strComponent } from '@stufftr/ui/react';
import type { NostrPostAddress } from '@stufftr/web/address-view';
import { withRegistry } from './registry';

/** One event by its address or id, shown by its kind */
export const StrPostAddress = /* @__PURE__ */ strComponent<NostrPostAddress>(
  'str-post-address',
  withRegistry(() => import('@stufftr/web/address-view'))
);
