/** Drafts as data the user chooses the place of (ADR-0033): on their devices unless they say else */

import type { RegisteredStores } from './storeRegistry';
import { syncsDrafts } from './sync';

export const DRAFT_STORES: RegisteredStores = {
  id: 'drafts',
  label: 'Drafts',
  stores: {
    path: 'drafts',
    data: {
      drafts: {
        label: 'Posts you haven’t published',
        default: 'private',
        max: 'private',
        merge: 'newest',
        text: true,
      },
    },
  },
  // A draft that is no post says what of the app it is (`owner`): its package registers it
  item: (item) =>
    syncsDrafts(item) && !item.draft?.owner ? { path: 'drafts', data: 'drafts' } : undefined,
};
