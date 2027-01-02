import type { ConcordEnvelopeDatabaseFactory } from '@applesauce/concord/client';

/** Keeps what the library read from relays, so a community isn't read from the start every time */
export interface ConcordHistory {
  /** The library's store of one account and community */
  database: ConcordEnvelopeDatabaseFactory;
  /** Removes all of an account */
  clear: (pubkey: string) => Promise<void>;
}
