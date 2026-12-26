/** @stufftr/plugin-hashtag/react - Hashtags as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrHashtagInput as StrHashtagInputElement,
  StrHashtagView as StrHashtagViewElement,
} from './web';

/** The input of a `StrHashtag` field */
export const StrHashtagInput = /* @__PURE__ */ fieldInput<StrHashtagInputElement>(
  'str-hashtag-input',
  () => import('./web')
);

/** A `StrHashtag` field’s value */
export const StrHashtagView = /* @__PURE__ */ strComponent<StrHashtagViewElement>(
  'str-hashtag-view',
  () => import('./web')
);
