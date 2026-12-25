import type { StrKeptData as StrKeptDataElement } from '@stufftr/ui/web/kept-data';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onChange: 'str-kept-change' } as const;

/** Where the user keeps their data: `items`, a switch each; `onChange` gets `{ key, on }` */
export const StrKeptData: StrComponent<StrKeptDataElement, typeof EVENTS> = strComponent<
  StrKeptDataElement,
  typeof EVENTS
>('str-kept-data', () => import('@stufftr/ui/web/kept-data'), EVENTS);
