/** @stufftr/plugin-wiki-entity/react - Links to wiki pages as React components */

import { strComponent } from '@stufftr/ui/react';
import type {
  StrEntity as StrEntityElement,
  StrWikiEntityView as StrWikiEntityViewElement,
} from './web';

const ENTITY_EVENTS = { onChange: 'str-value-changed', onCreate: 'wiki-entity-create' } as const;

/** Picks a wiki page, or makes one */
export const StrEntity = /* @__PURE__ */ strComponent<StrEntityElement, typeof ENTITY_EVENTS>(
  'str-entity',
  () => import('./web'),
  ENTITY_EVENTS
);

/** A picked wiki page */
export const StrWikiEntityView = /* @__PURE__ */ strComponent<StrWikiEntityViewElement>(
  'str-wiki-entity-view',
  () => import('./web')
);
