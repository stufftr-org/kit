/**
 * @stufftr/ai/components - `StrAiSettings` for pages, and "Fill with AI" in the composer's menu;
 * `/web` loads when one is opened. Import a provider too (`@stufftr/ai/claude`)
 */

import { registerAi } from './stub';

registerAi(() => import('./web'));
