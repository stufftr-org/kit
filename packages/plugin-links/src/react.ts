/** @stufftr/plugin-links/react - Links as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrLinksInput as StrLinksInputElement,
  StrLinksView as StrLinksViewElement,
} from './web';
import type { StrEmbed as StrEmbedElement } from './web/embed';
import type { StrLink as StrLinkElement } from './web/link';

/** The input of a `StrLinks` field */
export const StrLinksInput = /* @__PURE__ */ fieldInput<StrLinksInputElement>(
  'str-links-input',
  () => import('./web')
);

/** A `StrLinks` field’s value */
export const StrLinksView = /* @__PURE__ */ strComponent<StrLinksViewElement>(
  'str-links-view',
  () => import('./web')
);

/** A link as a card with its preview */
export const StrLink = /* @__PURE__ */ strComponent<StrLinkElement>(
  'str-link',
  () => import('./web/link')
);

/** A link as its player */
export const StrEmbed = /* @__PURE__ */ strComponent<StrEmbedElement>(
  'str-embed',
  () => import('./web/embed')
);
