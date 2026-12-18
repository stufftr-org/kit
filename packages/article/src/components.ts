/**
 * @stufftr/article/components - The article's component for dashboards (#458), registered as a stub:
 * its element (`/web`) loads when a dashboard places it
 */

import { registerComponent } from '@stufftr/plugins/components';

registerComponent({
  id: 'str-article',
  tagName: 'str-article',
  load: () => import('./web'),
  input: {
    type: 'object',
    required: ['address'],
    properties: {
      address: { type: 'string', description: '30023:<pubkey>:<d-tag>' },
      thread: { type: 'boolean', description: 'With its comments' },
      relays: { type: 'array', items: { type: 'string' } },
    },
  },
});
