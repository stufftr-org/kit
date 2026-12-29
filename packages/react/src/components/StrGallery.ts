import { strComponent } from '@stufftr/ui/react';
import type { StrPostGallery } from '@stufftr/web/gallery';
import { withRegistry } from './registry';

/** A feed as its posts’ photos and videos */
export const StrGallery = /* @__PURE__ */ strComponent<StrPostGallery>(
  'str-post-gallery',
  withRegistry(() => import('@stufftr/web/gallery'))
);
