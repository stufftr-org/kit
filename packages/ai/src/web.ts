/**
 * @stufftr/ai/web - The user's AI and its key (`<str-ai-settings>`), and the AI fill dialog
 * (`<str-ai-fill>`), registered as the `ai-fill` action at
 * `composer-menu`: the composer's "⋯" menu offers it. Import a provider too
 * (`@stufftr/ai/claude`, `@stufftr/ai/gemini`).
 */

import { registerAction } from '@stufftr/plugins/actions';
import { AI_FILL_MENU_ACTION } from './fillAction';
import './web/aiFill';
import './web/aiSettings';

export { type AiFillMessages, DEFAULT_AI_FILL_MESSAGES } from './aiFillMessages';
export { type AiSettingsMessages, DEFAULT_AI_SETTINGS_MESSAGES } from './aiSettingsMessages';
export { StrAiFill } from './web/aiFill';
export { StrAiSettings } from './web/aiSettings';
export type { FillableComposer } from './web/fillable';

registerAction(AI_FILL_MENU_ACTION);
