import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrGrid as StrGridElement } from '@stufftr/ui/web/grid';

/** Its children side by side in responsive columns */
export const StrGrid: StrComponent<StrGridElement> = /* @__PURE__ */ strComponent<StrGridElement>(
  'str-grid',
  () => import('@stufftr/ui/web/grid')
);
