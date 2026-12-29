import { strComponent } from '@stufftr/ui/react';
import type { StrMenuButton as StrMenuButtonElement } from '@stufftr/ui/web/menu-button';

const EVENTS = { onOpen: 'str-open', onSelect: 'str-select' } as const;

/** A ⋯ button that opens a menu of `items` or its children */
export const StrMenuButton = /* @__PURE__ */ strComponent<StrMenuButtonElement, typeof EVENTS>(
  'str-menu-button',
  () => import('@stufftr/ui/web/menu-button'),
  EVENTS
);
