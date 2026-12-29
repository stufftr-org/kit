import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrTabs as StrTabsElement } from '@stufftr/ui/web/tabs';

const EVENTS = { onSelect: 'str-select' } as const;

/** Tabs: its `StrSection` children, one shown at a time */
export const StrTabs: StrComponent<StrTabsElement, typeof EVENTS> = /* @__PURE__ */ strComponent<
  StrTabsElement,
  typeof EVENTS
>('str-tabs', () => import('@stufftr/ui/web/tabs'), EVENTS);
