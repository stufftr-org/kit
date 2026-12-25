import type { StrSplit as StrSplitElement } from '@stufftr/ui/web/split';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onResize: 'str-resize', onCollapse: 'str-collapse' } as const;

/** Two parts side by side, the user moves the border */
export const StrSplit: StrComponent<StrSplitElement, typeof EVENTS> = strComponent<
  StrSplitElement,
  typeof EVENTS
>('str-split', () => import('@stufftr/ui/web/split'), EVENTS);
