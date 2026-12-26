/** @stufftr/plugin-profile/react - People as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrProfileInput as StrProfileInputElement,
  StrProfileView as StrProfileViewElement,
} from './web';

/** The input of a `StrProfile` field */
export const StrProfileInput = /* @__PURE__ */ fieldInput<StrProfileInputElement>(
  'str-profile-input',
  () => import('./web')
);

/** A `StrProfile` field’s value */
export const StrProfileView = /* @__PURE__ */ strComponent<StrProfileViewElement>(
  'str-profile-view',
  () => import('./web')
);
