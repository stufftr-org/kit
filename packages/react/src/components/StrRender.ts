import type { StrRender as StrRenderElement } from '@stufftr/web/render';
import { withRegistry } from './registry';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onStateChange: 'str-state-change' } as const;

/** Draws a json-render spec with the registered components */
export const StrRender: StrComponent<StrRenderElement, typeof EVENTS> = strComponent<
  StrRenderElement,
  typeof EVENTS
>(
  'str-render',
  withRegistry(() => import('@stufftr/web/render')),
  EVENTS
);
