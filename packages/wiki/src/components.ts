/**
 * @stufftr/wiki/components - The wiki's component for dashboards (#458), registered as a stub: its
 * element (`/web`) loads when a dashboard places it
 */

import { registerComponent } from '@stufftr/plugins/components';

registerComponent({
  id: 'str-wiki-page',
  tagName: 'str-wiki-view',
  load: () => import('./web/index'),
  input: {
    type: 'object',
    properties: {
      address: { type: 'string', description: '30818:<pubkey>:<d-tag>' },
      entityId: { type: 'string', description: "The page's d-tag, by any author" },
      hideSections: { type: 'boolean' },
      relays: { type: 'array', items: { type: 'string' } },
    },
  },
});
