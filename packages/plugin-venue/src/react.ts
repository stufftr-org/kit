/** @stufftr/plugin-venue/react - Places as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrVenueInput as StrVenueInputElement,
  StrVenueView as StrVenueViewElement,
} from './web';
import type { StrPlaceDetail as StrPlaceDetailElement } from './web/placeDetail';

/** Picks a place, from Nostr and OpenStreetMap */
export const StrVenueInput = /* @__PURE__ */ fieldInput<StrVenueInputElement>(
  'str-venue-input',
  () => import('./web')
);

/** A picked place */
export const StrVenueView = /* @__PURE__ */ strComponent<StrVenueViewElement>(
  'str-venue-view',
  () => import('./web')
);

const PLACE_DETAIL_EVENTS = { onReady: 'str-place-detail-ready' } as const;

/** Everything known of a place */
export const StrPlaceDetail = /* @__PURE__ */ strComponent<
  StrPlaceDetailElement,
  typeof PLACE_DETAIL_EVENTS
>('str-place-detail', () => import('./web/placeDetail'), PLACE_DETAIL_EVENTS);
