/** @stufftr/article/react - Long-form articles (NIP-23) as React components */

import { strComponent } from '@stufftr/ui/react';
import type { NostrArticle } from './web/article';

/** An article, by its `address` or `event` */
export const StrArticle = /* @__PURE__ */ strComponent<NostrArticle>(
  'str-article',
  () => import('./web/article')
);
