/** @stufftr/plugin-profile/react - People as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrProfileInput as StrProfileInputElement,
  StrProfileView as StrProfileViewElement,
} from './web';
import type { StrPeopleSearch as StrPeopleSearchElement } from './web/peopleSearch';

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

const PEOPLE_SEARCH_EVENTS = { onPick: 'str-person-pick' } as const;

/** Finds people by name, npub or address */
export const StrPeopleSearch = /* @__PURE__ */ strComponent<
  StrPeopleSearchElement,
  typeof PEOPLE_SEARCH_EVENTS
>('str-people-search', () => import('./web/peopleSearch'), PEOPLE_SEARCH_EVENTS);
