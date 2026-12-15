/**
 * @stufftr/list/components - The list's component for dashboards (#458), registered as a stub: its
 * element (`/web`) loads when a dashboard places it
 */

import { registerComponent } from '@stufftr/plugins/components';

registerComponent({
  id: 'str-list',
  tagName: 'str-list-view',
  load: () => import('./web'),
  input: {
    type: 'object',
    required: ['address'],
    properties: {
      address: { type: 'string', description: '30003:<pubkey>:<d-tag>' },
      relays: { type: 'array', items: { type: 'string' } },
    },
  },
});
