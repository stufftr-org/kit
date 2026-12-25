import type { StrButton as StrButtonElement } from '@stufftr/ui/web/button';
import { type StrComponent, strComponent } from './strComponent';

/** A button (`label`, `icon`, `variant`) */
export const StrButton: StrComponent<StrButtonElement> = strComponent<StrButtonElement>(
  'str-button',
  () => import('@stufftr/ui/web/button')
);
