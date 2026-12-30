/** Texts of what a synced storage uses (`storageDetailsView`): of `<str-post-sync>` and of a group's */

import type { SyncRelay } from '../storageDetails';

export interface StorageDetailsMessages {
  /** Beside the code */
  storage: string;
  storageHint: string;
  relays: string;
  /** How a relay does; `since`: this device is up to date with it since then */
  relayStatus: (status: SyncRelay['status'], since: Date | undefined, error?: string) => string;
  /** The storage's size, e.g. "1.2 MB" */
  size: (size: string) => string;
  noRelays: string;
  /** Above the Nostr relays with its key, where it is kept there */
  keyRelays: string;
}

export const DEFAULT_STORAGE_DETAILS_MESSAGES: StorageDetailsMessages = {
  storage: 'Storage',
  storageHint:
    'Devices with the same code share one storage. The code is safe to show: it opens nothing.',
  relays: 'Passed between your devices by (Evolu)',
  relayStatus: (status, since, error) => {
    if (status === 'Synced')
      return since ? `up to date since ${since.toLocaleString()}` : 'up to date';
    if (status === 'Syncing') return 'connecting…';
    if (error === 'ProtocolQuotaError') return 'full: it takes no more data from you';
    if (status === 'Error') return `refuses the data (${error ?? 'no reason given'})`;
    return since ? `not connected, last up to date ${since.toLocaleString()}` : 'not connected';
  },
  size: (size) => `${size}, with every change so far`,
  noRelays: 'No relay: this device syncs with no other.',
  keyRelays: 'Its encrypted key is kept on (Nostr)',
};
