/** Events as relays really send them: signed (forged ones are dropped, #757) */

import { finalizeEvent, generateSecretKey } from 'nostr-tools/pure';
import type { SignedEvent } from './index';

const key = generateSecretKey();

/** An event signed with the tests' key */
export const signed = (event: Partial<SignedEvent> = {}, by = key): SignedEvent =>
  JSON.parse(
    JSON.stringify(
      finalizeEvent({ kind: 1, created_at: 100, content: '', tags: [], ...event } as never, by)
    )
  ) as SignedEvent;
