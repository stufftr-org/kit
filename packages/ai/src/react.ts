/** @stufftr/ai/react - Filling in a form with AI, as a React component */

import { strComponent } from '@stufftr/ui/react';
import type { StrAiFill as StrAiFillElement } from './web/aiFill';

const AI_FILL_EVENTS = { onFilled: 'str-ai-filled' } as const;

/** Fills a form’s fields from a text */
export const StrAiFill = /* @__PURE__ */ strComponent<StrAiFillElement, typeof AI_FILL_EVENTS>(
  'str-ai-fill',
  () => import('./web/aiFill'),
  AI_FILL_EVENTS
);
