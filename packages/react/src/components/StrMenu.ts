import type { StrSectionMenu as StrMenuElement } from '@stufftr/ui/web/section-menu';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onSelect: 'str-select' } as const;

/** Its `StrSection` children as a menu beside them, one shown at a time */
export const StrMenu: StrComponent<StrMenuElement, typeof EVENTS> = strComponent<
  StrMenuElement,
  typeof EVENTS
>('str-section-menu', () => import('@stufftr/ui/web/section-menu'), EVENTS);
