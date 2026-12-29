import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrDrawer as StrDrawerElement } from '@stufftr/ui/web/drawer';

const EVENTS = { onToggle: 'str-toggle', onSelect: 'str-select' } as const;

/** A menu that slides in from a side */
export const StrDrawer: StrComponent<StrDrawerElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrDrawerElement, typeof EVENTS>(
    'str-drawer',
    () => import('@stufftr/ui/web/drawer'),
    EVENTS
  );
