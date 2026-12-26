import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrSection as StrSectionElement } from '@stufftr/ui/web/section';

/** A part of the page (`label`, `icon`; its `id` the anchor): a tab, a menu entry or a heading */
export const StrSection: StrComponent<StrSectionElement> =
  /* @__PURE__ */ strComponent<StrSectionElement>(
    'str-section',
    () => import('@stufftr/ui/web/section')
  );
