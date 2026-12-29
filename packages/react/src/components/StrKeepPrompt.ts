import { strComponent } from '@stufftr/ui/react';
import type { StrKeepPrompt as StrKeepPromptElement } from '@stufftr/ui/web/keep-prompt';

const EVENTS = { onAnswer: 'str-keep-answer' } as const;

/** Asks before values first leave this device */
export const StrKeepPrompt = /* @__PURE__ */ strComponent<StrKeepPromptElement, typeof EVENTS>(
  'str-keep-prompt',
  () => import('@stufftr/ui/web/keep-prompt'),
  EVENTS
);
