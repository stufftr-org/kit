/**
 * @stufftr/cdn - ai: "Fill with AI" in every form's menu and `StrAiSettings` for pages, with the
 * user's own key (#1030). Small: the dialog, the settings and the AIs (Claude, Gemini) load when
 * somebody opens one, an AI's own library when it is asked. Split build only.
 */

import { registerAi } from '@stufftr/ai/stub';

/** Everything of `@stufftr/ai`, for a page's own code */
export const loadAi = () => import('./aiParts');

registerAi(loadAi);
