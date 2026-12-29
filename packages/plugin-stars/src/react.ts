/** @stufftr/plugin-stars/react - A star rating as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrStarsInput as StrStarsInputElement,
  StrStarsView as StrStarsViewElement,
} from './web';

/** The input of a `StrStars` field */
export const StrStarsInput = /* @__PURE__ */ fieldInput<StrStarsInputElement>(
  'str-stars-input',
  () => import('./web')
);

/** A `StrStars` field’s value */
export const StrStarsView = /* @__PURE__ */ strComponent<StrStarsViewElement>(
  'str-stars-view',
  () => import('./web')
);
