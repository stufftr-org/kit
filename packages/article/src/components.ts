/**
 * @stufftr/article/components - The article's component for dashboards (#458), registered as a stub:
 * its element (`/web`) loads when a dashboard places it
 */

import { registerKindPostType } from '@stufftr/manifest/kindPostTypes';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { manifestRelays } from '@stufftr/plugins/contractSchemas';
import { ARTICLE_ENVELOPE } from './articleManifest';

// Articles without a post type of their own are drawn with it (#698)
registerKindPostType(ARTICLE_ENVELOPE);

registerComponent({
  id: 'str-article',
  tagName: 'str-article',
  load: () => import('./web'),
  input: strictInput(
    {
      address: { type: 'string', description: '30023:<pubkey>:<d-tag>' },
      thread: { type: 'boolean', description: 'With its comments' },
      relays: {
        type: 'array',
        items: { type: 'string' },
        description: 'Relay URLs it reads the article from',
      },
      manifestRelays,
    },
    {
      required: ['address'],
      description: 'One long-form article (NIP-23) by its address, its newest version',
    }
  ),
});
