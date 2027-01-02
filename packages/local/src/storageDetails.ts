/** What the user sees of a storage that syncs through Evolu's relays: their own, or a group's */

/** One of Evolu's relays */
export interface SyncRelay {
  url: string;
  status: 'Syncing' | 'Synced' | 'Disconnected' | 'Error';
  /** With `Error`: Evolu's name of it, e.g. `ProtocolQuotaError` (the relay's limit per user) */
  error?: string;
  /** It has everything of the storage now, of earlier epochs too */
  hasAll?: boolean;
  /** Unix seconds: when this device last got up to date with it */
  upToDateSince?: number;
}

export interface StorageDetails {
  /** The same wherever the storage is shared; opens nothing */
  code: string;
  /** The bytes a relay counts for it, with every change so far; undefined: not known */
  bytes?: number;
  /** Evolu's relays, which pass the data on */
  relays: SyncRelay[];
}

/** Whether no relay takes the storage's data, and if so whether they are full */
export const refusedBy = ({ relays }: StorageDetails): 'full' | 'refused' | undefined => {
  if (relays.length === 0 || relays.some((r) => r.status !== 'Error')) return undefined;
  return relays.every((r) => r.error === 'ProtocolQuotaError') ? 'full' : 'refused';
};
