/** @stufftr/embed/react - Embedding, as a React component */

import { strComponent } from '@stufftr/ui/react';
import type { NostrPostEmbed } from './web/embedElement';

/** The snippet, link and preview to put a component on another page */
export const StrPostEmbed = /* @__PURE__ */ strComponent<NostrPostEmbed>(
  'str-post-embed',
  () => import('./web/embedElement')
);
