import { strComponent } from '@stufftr/ui/react';
import type { StrListFilters as StrListFiltersElement } from '@stufftr/web/list-filters';
import { withRegistry } from './registry';

const EVENTS = { onChange: 'str-scope-change' } as const;

/** A feed’s filters */
export const StrListFilters = /* @__PURE__ */ strComponent<StrListFiltersElement, typeof EVENTS>(
  'str-list-filters',
  withRegistry(() => import('@stufftr/web/list-filters')),
  EVENTS
);
