/** @stufftr/ai/react - Filling in a form with AI, as a React component */

import { strComponent } from '@stufftr/ui/react';
import type { StrAiFill as StrAiFillElement } from './web/aiFill';
import type { StrAiSettings as StrAiSettingsElement } from './web/aiSettings';

const AI_FILL_EVENTS = { onFilled: 'str-ai-filled' } as const;

/** Fills a form’s fields from a text */
export const StrAiFill = /* @__PURE__ */ strComponent<StrAiFillElement, typeof AI_FILL_EVENTS>(
  'str-ai-fill',
  () => import('./web/aiFill'),
  AI_FILL_EVENTS
);

const AI_SETTINGS_EVENTS = { onSaved: 'str-ai-settings-saved' } as const;

/** The user's AI and its key, and where they are kept */
export const StrAiSettings = /* @__PURE__ */ strComponent<
  StrAiSettingsElement,
  typeof AI_SETTINGS_EVENTS
>('str-ai-settings', () => import('./web/aiSettings'), AI_SETTINGS_EVENTS);
