/**
 * @stufftr/ai/web - The AI fill dialog (`<str-ai-fill>`), registered as the `ai-fill` action at
 * `composer-menu`: the composer's "⋯" menu offers it. Import a provider too
 * (`@stufftr/ai/claude`, `@stufftr/ai/gemini`).
 */

import { registerAction } from '@stufftr/plugins/actions';
import { DEFAULT_AI_FILL_MESSAGES } from './aiFillMessages';
import { AI_FILL_ACTION, AI_FILL_INPUT } from './index';
import './web/aiFill';

export { type AiFillMessages, DEFAULT_AI_FILL_MESSAGES } from './aiFillMessages';
export { StrAiFill } from './web/aiFill';
export type { FillableComposer } from './web/fillable';

registerAction({
  id: AI_FILL_ACTION,
  place: 'composer-menu',
  label: DEFAULT_AI_FILL_MESSAGES.label,
  tagName: 'str-ai-fill',
  input: AI_FILL_INPUT,
  needs: { consent: ['third-party'], keys: ['ai-provider-key'] },
});
