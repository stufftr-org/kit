import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrRender as StrRenderElement } from '@stufftr/web/render';
import { withRegistry } from './registry';

const EVENTS = { onStateChange: 'str-state-change' } as const;

/** Draws a json-render spec with the registered components */
export const StrRender: StrComponent<StrRenderElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrRenderElement, typeof EVENTS>(
    'str-render',
    withRegistry(() => import('@stufftr/web/render')),
    EVENTS
  );
