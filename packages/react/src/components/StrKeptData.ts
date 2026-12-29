import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrKeptData as StrKeptDataElement } from '@stufftr/ui/web/kept-data';

const EVENTS = { onChange: 'str-kept-change' } as const;

/** Where the user keeps their data: `items`, a switch each; `onChange` gets `{ key, on }` */
export const StrKeptData: StrComponent<StrKeptDataElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrKeptDataElement, typeof EVENTS>(
    'str-kept-data',
    () => import('@stufftr/ui/web/kept-data'),
    EVENTS
  );
