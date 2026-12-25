import type { StrCombo as StrComboElement } from '@stufftr/ui/web/combo';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onChange: 'str-change' } as const;

/** A choice from a list, one or several */
export const StrCombo: StrComponent<StrComboElement, typeof EVENTS> = strComponent<
  StrComboElement,
  typeof EVENTS
>('str-combo', () => import('@stufftr/ui/web/combo'), EVENTS);
