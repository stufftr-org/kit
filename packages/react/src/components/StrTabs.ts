import type { StrTabs as StrTabsElement } from '@stufftr/ui/web/tabs';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onSelect: 'str-select' } as const;

/** Tabs: its `StrSection` children, one shown at a time */
export const StrTabs: StrComponent<StrTabsElement, typeof EVENTS> = strComponent<
  StrTabsElement,
  typeof EVENTS
>('str-tabs', () => import('@stufftr/ui/web/tabs'), EVENTS);
