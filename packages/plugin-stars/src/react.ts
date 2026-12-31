/** @stufftr/plugin-stars/react - A star rating as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrChapterRatingsView as StrChapterRatingsViewElement,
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

/** The points of a `StrChapterRatings` field */
export const StrChapterRatingsView = /* @__PURE__ */ strComponent<StrChapterRatingsViewElement>(
  'str-chapter-ratings-view',
  () => import('./web')
);
