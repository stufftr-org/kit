import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrButton as StrButtonElement } from '@stufftr/ui/web/button';

const EVENTS = { onPress: 'click' } as const;

/** A button (`label`, `icon`, `variant`) */
export const StrButton: StrComponent<StrButtonElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrButtonElement, typeof EVENTS>(
    'str-button',
    () => import('@stufftr/ui/web/button'),
    EVENTS
  );
