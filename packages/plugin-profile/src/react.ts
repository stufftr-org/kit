/** @stufftr/plugin-profile/react - People as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrProfileInput as StrProfileInputElement,
  StrProfileView as StrProfileViewElement,
} from './web';
import type { StrFollow as StrFollowElement } from './web/follow';
import type { StrPerson as StrPersonElement } from './web/person';
import type { StrPersonScan as StrPersonScanElement } from './web/personScan';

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

/** A person's card */
export const StrPerson = /* @__PURE__ */ strComponent<StrPersonElement>(
  'str-person',
  () => import('./web/person')
);

/** Follows a person, or unfollows them */
export const StrFollow = /* @__PURE__ */ strComponent<StrFollowElement>(
  'str-follow',
  () => import('./web/follow')
);

/** Scans a person's QR code, then shows their card */
export const StrPersonScan = /* @__PURE__ */ strComponent<StrPersonScanElement>(
  'str-person-scan',
  () => import('./web/personScan')
);
