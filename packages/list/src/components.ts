/**
 * @stufftr/list/components - The list's component for dashboards (#458), registered as a stub: its
 * element (`/web`) loads when a dashboard places it
 */

import { registerComponent, strictInput } from '@stufftr/plugins/components';

registerComponent({
  id: 'str-list-view',
  tagName: 'str-list-view',
  load: () => import('./web'),
  input: strictInput(
    {
      address: { type: 'string', description: '30003:<pubkey>:<d-tag>' },
      relays: {
        type: 'array',
        items: { type: 'string' },
        description: 'Relay URLs it reads the list from',
      },
    },
    { required: ['address'], description: 'One list (NIP-51) by its address, with its items' }
  ),
});
