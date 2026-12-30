/**
 * @stufftr/plugin-payment/components - The zap button for a page (`StrZap`), registered as a stub:
 * its element loads when one is placed.
 */

import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { text } from '@stufftr/plugins/contractSchemas';

registerComponent({
  id: 'str-zap',
  tagName: 'str-zap',
  load: () => import('./web/zap'),
  input: strictInput(
    {
      to: {
        ...text,
        description:
          'Who or what gets the zap: a person (`npub1…`, `nprofile1…`) or a page of theirs (`naddr1…`)',
      },
    },
    {
      required: ['to'],
      description: 'A button to zap a person or a page (NIP-57), and who zapped it with how much',
    }
  ),
});
