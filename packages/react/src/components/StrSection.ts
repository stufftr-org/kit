import type { StrSection as StrSectionElement } from '@stufftr/ui/web/section';
import { type StrComponent, strComponent } from './strComponent';

/** A part of the page (`label`, `icon`; its `id` the anchor): a tab, a menu entry or a heading */
export const StrSection: StrComponent<StrSectionElement> = strComponent<StrSectionElement>(
  'str-section',
  () => import('@stufftr/ui/web/section')
);
