/** @stufftr/plugin-geo/react - Locations as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type { StrGeoInput as StrGeoInputElement, StrGeoView as StrGeoViewElement } from './web';

/** The input of a `StrGeo` field */
export const StrGeoInput = /* @__PURE__ */ fieldInput<StrGeoInputElement>(
  'str-geo-input',
  () => import('./web')
);

/** A `StrGeo` field’s value */
export const StrGeoView = /* @__PURE__ */ strComponent<StrGeoViewElement>(
  'str-geo-view',
  () => import('./web')
);
