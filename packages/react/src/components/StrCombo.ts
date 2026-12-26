import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrCombo as StrComboElement } from '@stufftr/ui/web/combo';

const EVENTS = { onChange: 'str-change' } as const;

/** A choice from a list, one or several */
export const StrCombo: StrComponent<StrComboElement, typeof EVENTS> = /* @__PURE__ */ strComponent<
  StrComboElement,
  typeof EVENTS
>('str-combo', () => import('@stufftr/ui/web/combo'), EVENTS);
