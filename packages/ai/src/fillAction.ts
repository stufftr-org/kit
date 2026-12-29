/** The `ai-fill` action as data, so a stub offers it without loading the rest */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import type { Action } from '@stufftr/plugins/actions';
import { DEFAULT_AI_FILL_MESSAGES } from './aiFillMessages';

/** The registered action of AI fill (`/web` registers it at `composer-menu`) */
export const AI_FILL_ACTION = 'ai-fill';

/** The action's input: fields it never fills */
export const AI_FILL_INPUT: JsonSchema = {
  type: 'object',
  properties: { exclude: { type: 'array', items: { type: 'string' } } },
  additionalProperties: false,
};

/** In the composer's "⋯" menu */
export const AI_FILL_MENU_ACTION: Action = {
  id: AI_FILL_ACTION,
  place: 'composer-menu',
  label: DEFAULT_AI_FILL_MESSAGES.label,
  tagName: 'str-ai-fill',
  input: AI_FILL_INPUT,
  needs: { consent: ['third-party'], keys: ['ai-provider-key'] },
};
