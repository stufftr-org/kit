/**
 * Deletion requests (NIP-09) in a store that keeps them as events rather than removing what they
 * name (a private space, `groupStore`): what a reader leaves out. Only the author's own request
 * counts; by address, it removes the versions published up to the request. Pure functions.
 */

import type { SignedEvent } from '@stufftr/signer';
import { getDeleteAddressStrings, getDeleteIds } from 'applesauce-core/helpers/delete';

/** The deletion request kind (NIP-09) */
export const DELETION_KIND = 5;

/** An event's address (`kind:pubkey:d`), for addressable and replaceable kinds */
const addressOf = (event: SignedEvent): string | undefined => {
  const { kind } = event;
  if (kind >= 30000 && kind < 40000) {
    const d = event.tags.find((tag) => tag[0] === 'd')?.[1] ?? '';
    return `${kind}:${event.pubkey}:${d}`;
  }
  if (kind === 0 || kind === 3 || (kind >= 10000 && kind < 20000)) {
    return `${kind}:${event.pubkey}:`;
  }
  return undefined;
};

/** The filters that find the deletion requests of `events` */
export const deletionFilters = (events: readonly SignedEvent[]) => {
  const ids = events.map((event) => event.id);
  const addresses = events.flatMap((event) => addressOf(event) ?? []);
  return [
    ...(ids.length > 0 ? [{ kinds: [DELETION_KIND], '#e': ids }] : []),
    ...(addresses.length > 0 ? [{ kinds: [DELETION_KIND], '#a': addresses }] : []),
  ];
};

/** `events` without those their own author asked to delete (`deletions`) */
export function withoutDeleted(
  events: readonly SignedEvent[],
  deletions: readonly SignedEvent[]
): SignedEvent[] {
  const ids = new Set<string>();
  const addresses = new Map<string, number>();
  for (const request of deletions) {
    if (request.kind !== DELETION_KIND) continue;
    for (const id of getDeleteIds(request)) ids.add(`${request.pubkey}:${id}`);
    for (const address of getDeleteAddressStrings(request)) {
      if (address.split(':')[1] !== request.pubkey) continue;
      addresses.set(address, Math.max(addresses.get(address) ?? 0, request.created_at));
    }
  }
  return events.filter((event) => {
    if (ids.has(`${event.pubkey}:${event.id}`)) return false;
    const address = addressOf(event);
    const until = address === undefined ? undefined : addresses.get(address);
    return until === undefined || event.created_at > until;
  });
}
