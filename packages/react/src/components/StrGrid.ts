import type { StrGrid as StrGridElement } from '@stufftr/ui/web/grid';
import { type StrComponent, strComponent } from './strComponent';

/** Its children side by side in responsive columns */
export const StrGrid: StrComponent<StrGridElement> = strComponent<StrGridElement>(
  'str-grid',
  () => import('@stufftr/ui/web/grid')
);
