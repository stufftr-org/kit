import type { StrDrawer as StrDrawerElement } from '@stufftr/ui/web/drawer';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onToggle: 'str-toggle', onSelect: 'str-select' } as const;

/** A menu that slides in from a side */
export const StrDrawer: StrComponent<StrDrawerElement, typeof EVENTS> = strComponent<
  StrDrawerElement,
  typeof EVENTS
>('str-drawer', () => import('@stufftr/ui/web/drawer'), EVENTS);
