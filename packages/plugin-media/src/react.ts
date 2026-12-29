/** @stufftr/plugin-media/react - Photos and videos as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrMediaInput as StrMediaInputElement,
  StrMediaView as StrMediaViewElement,
} from './web';
import type { StrMediaGallery as StrMediaGalleryElement } from './web/gallery';

/** The input of a `StrMedia` field */
export const StrMediaInput = /* @__PURE__ */ fieldInput<StrMediaInputElement>(
  'str-media-input',
  () => import('./web')
);

/** A `StrMedia` field’s value */
export const StrMediaView = /* @__PURE__ */ strComponent<StrMediaViewElement>(
  'str-media-view',
  () => import('./web')
);

/** Photos and videos as a grid, a row or a feed */
export const StrMediaGallery = /* @__PURE__ */ strComponent<StrMediaGalleryElement>(
  'str-media-gallery',
  () => import('./web/gallery')
);
