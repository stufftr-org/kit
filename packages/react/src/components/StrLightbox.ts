import { strComponent } from '@stufftr/ui/react';
import type { StrLightbox as StrLightboxElement } from '@stufftr/ui/web/lightbox';

/** Photos and videos large, one at a time */
export const StrLightbox = /* @__PURE__ */ strComponent<StrLightboxElement>(
  'str-lightbox',
  () => import('@stufftr/ui/web/lightbox')
);
