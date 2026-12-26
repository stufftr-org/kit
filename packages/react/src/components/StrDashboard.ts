import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrDashboard as StrDashboardElement } from '@stufftr/web/render';
import { registered } from './registry';

const EVENTS = { onStateChange: 'str-state-change' } as const;

/** A page made from a manifest */
export const StrDashboard: StrComponent<StrDashboardElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrDashboardElement, typeof EVENTS>(
    'str-dashboard',
    registered('str-dashboard'),
    EVENTS
  );
