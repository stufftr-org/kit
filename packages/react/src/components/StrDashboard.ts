import type { StrDashboard as StrDashboardElement } from '@stufftr/web/render';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onStateChange: 'str-state-change' } as const;

/** A page made from a manifest */
export const StrDashboard: StrComponent<StrDashboardElement, typeof EVENTS> = strComponent<
  StrDashboardElement,
  typeof EVENTS
>('str-dashboard', 'str-dashboard', EVENTS);
