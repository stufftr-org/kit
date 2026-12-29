/** Key packages (kind 30443): how people say they can be added to Marmot chats, one per device */

import { createInviteIntent } from '@internet-privacy/marmot-ts';
import { newestFirst } from '@stufftr/core/helpers/compare';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { fetchEvents, fetchUserRelays, type SignedEvent } from '@stufftr/signer';

export const KEY_PACKAGE_KIND = 30443;

/** How many devices of a person are added to a chat: the ones set up last */
const MAX_DEVICES = 5;

/**
 * Whether marmot-ts takes it to add its author to a chat: an expired one, or one another app made
 * in a way it refuses, doesn't make the person reachable (#1036)
 */
function isUsable(event: SignedEvent): boolean {
  type KeyPackage = Parameters<typeof createInviteIntent>[0]['keyPackageEvent'];
  const keyPackageEvent = event as unknown as KeyPackage;
  try {
    createInviteIntent({ keyPackageEvent, actorPubkey: event.pubkey });
    return true;
  } catch {
    return false;
  }
}

/** The newest key package of each device (`d` tag), by person, the device set up last first */
function devicePackages(events: readonly SignedEvent[]): Map<string, SignedEvent[]> {
  const people = new Map<string, SignedEvent[]>();
  const seen = new Set<string>();
  for (const event of [...events].sort(newestFirst)) {
    const slot = `${event.pubkey}:${dTagOf(event) ?? ''}`;
    const devices = people.get(event.pubkey) ?? [];
    if (seen.has(slot) || devices.length >= MAX_DEVICES) continue;
    seen.add(slot);
    if (!isUsable(event)) continue;
    people.set(event.pubkey, [...devices, event]);
  }
  return people;
}

export async function fetchKeyPackages(
  pubkeys: readonly string[],
  relays: readonly string[]
): Promise<Map<string, SignedEvent[]>> {
  if (pubkeys.length === 0) return new Map();
  const from = await fetchUserRelays([...pubkeys], [...relays]);
  const filter = { kinds: [KEY_PACKAGE_KIND], authors: [...pubkeys] };
  return devicePackages(await fetchEvents(filter, from, { waitForAll: true }));
}
