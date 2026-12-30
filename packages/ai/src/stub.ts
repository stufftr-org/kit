/**
 * @stufftr/ai/stub - AI fill and its settings, offered without their code: "Fill with AI" in the
 * composer's menu and `StrAiSettings` for pages. `load` gets the rest when someone opens them:
 * `@stufftr/ai/web` and the providers
 */

import { registerBackupPart } from '@stufftr/local';
import { registerAction } from '@stufftr/plugins/actions';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { AI_FILL_MENU_ACTION } from './fillAction';

const device = () => import('./browser');

export function registerAi(load: () => Promise<unknown>): void {
  registerBackupPart({
    id: 'ai',
    label: 'Your AI and its key',
    save: async () => (await device()).savedAi(),
    restore: async (_pubkey, data) => (await device()).restoreAi(data),
  });
  registerAction({ ...AI_FILL_MENU_ACTION, load });
  registerComponent({
    id: 'str-ai-settings',
    tagName: 'str-ai-settings',
    load,
    input: strictInput(
      {},
      {
        description:
          "The reader's own AI and its key, for every form filled with AI; kept where they choose",
      }
    ),
    uses: ['services/ai'],
    viewOnly: true,
  });
}
