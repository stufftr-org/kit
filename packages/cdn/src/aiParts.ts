/** What `ai.ts` loads on demand: the elements, the AIs, and the keys in the page's sync */

import '@stufftr/ai/claude';
import '@stufftr/ai/gemini';
import '@stufftr/ai/web';
import { keepAiKeysInSync } from '@stufftr/ai/browser';

export { askFill, registerAiProvider } from '@stufftr/ai';
export { rememberedKey, rememberedProvider, rememberKey } from '@stufftr/ai/browser';

// Before the first form is drawn: the key may be the one of the user's other device
await keepAiKeysInSync();
