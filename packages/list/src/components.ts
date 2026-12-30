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
      address: {
        type: 'string',
        description:
          "`30003:<pubkey>:<d-tag>`, `30000:…` or `31924:…`; without it the reader's own lists",
      },
      label: {
        type: 'string',
        description: "What the reader's own list at `address` is called until it is made",
      },
      types: {
        type: 'array',
        items: { enum: ['people', 'events', 'calendars', 'venues', 'bookmarks'] },
        description:
          "Which of the reader's own lists it shows; default bookmarks, calendars and venues, with `create` all",
      },
      create: {
        enum: ['standard', 'all'],
        description:
          'The reader can make new lists: `standard`, of people, events and bookmarks (NIP-51), or `all`, also of calendars and venues, which other Nostr apps may not show',
      },
      relays: {
        type: 'array',
        items: { type: 'string' },
        description: 'Relay URLs it reads the list from',
      },
    },
    {
      description:
        'One list (NIP-51) by its address, or the reader’s own: their owner adds, removes and renames in place',
    }
  ),
});
