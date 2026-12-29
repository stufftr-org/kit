/**
 * Whether an event a relay sent is what its author signed (#757): its id is the hash of its content
 * and its signature is its pubkey's. A relay is anyone's, so without this check it could hand out
 * profiles, lists or posts "by" anybody.
 */

import { getEventHash, verifyEvent } from 'nostr-tools/pure';
import type { SignedEvent } from './index';

/** At most this many checked events are remembered; the oldest are forgotten first */
const MAX_CHECKED = 5000;

// Module state: the signature of each event that was right, by id: the same event from several
// relays costs one signature check (hashing is cheap, checking a signature isn't)
const checked = new Map<string, string>();

const isSigned = (event: SignedEvent): boolean => {
  const { id, pubkey, created_at, kind, tags, content, sig } = event;
  // A copy: nostr-tools marks what it checked, and the mark stays on changed copies (`{ ...event }`)
  if (!verifyEvent({ id, pubkey, created_at, kind, tags, content, sig })) return false;
  checked.set(event.id, event.sig);
  if (checked.size > MAX_CHECKED) {
    const oldest = checked.keys().next().value;
    if (oldest !== undefined) checked.delete(oldest);
  }
  return true;
};

/** The event in a relay's message, if its id and signature are right; else undefined */
export function verifiedRelayEvent(message: unknown): SignedEvent | undefined {
  const event = message as SignedEvent;
  try {
    const right =
      checked.has(event.id) && checked.get(event.id) === event.sig
        ? getEventHash(event) === event.id
        : isSigned(event);
    return right ? event : undefined;
  } catch {
    return undefined; // not an event at all
  }
}
