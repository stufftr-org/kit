/**
 * @stufftr/list/components - The list's component for dashboards (#458), registered as a stub: its
 * element (`/web`) loads when a dashboard places it
 */

import { ownSpace } from '@stufftr/local/private';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { registerMenuPages } from '@stufftr/plugins/menu';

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

// The manifests the user saved, for an app's menu (#943); its code loads with a menu that asks
const menu = () => import('./menuPages').then((m) => m.LIST_MENU_PAGES);
registerMenuPages({
  id: 'lists',
  canSave: () => ownSpace() !== undefined,
  change: async (src, save) => (await menu()).change(src, save),
  follow: (listener) => {
    let stop: (() => void) | undefined;
    let isOver = false;
    void menu().then((pages) => {
      if (!isOver) stop = pages.follow(listener);
    });
    return () => {
      isOver = true;
      stop?.();
    };
  },
});
