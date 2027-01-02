/** Key packages (kind 30443): how people say they can be added to Marmot chats, one per device */

import { createInviteIntent, getKeyPackage } from '@internet-privacy/marmot-ts';
import { newestFirst } from '@stufftr/core/helpers/compare';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { fetchEvents, fetchUserRelays, type SignedEvent } from '@stufftr/signer';

export const KEY_PACKAGE_KIND = 30443;

/**
 * Where people's lists and key packages are looked up too: White Noise keeps those of an account
 * made in it only on its own relays (#1175)
 */
export const LOOKUP_RELAYS: readonly string[] = [
  'wss://relay.eu.whitenoise.chat',
  'wss://relay.us.whitenoise.chat',
];

/** How many devices of a person are added to a chat: the ones set up last */
const MAX_DEVICES = 5;

/** The encryption marmot-ts makes groups and key packages with: X25519, AES-128-GCM, SHA-256, Ed25519 */
const CIPHERSUITE = 1;

/**
 * Whether it is made for the encryption our groups use. Each group has one, and only key packages
 * made for it can be added; apps with another one (a newer, post-quantum one) publish others (#1171).
 * Of one in the format from before marmot-ts 0.10, which it can't read, the tag says it (#1175)
 */
function isForOurGroups(event: SignedEvent): boolean {
  type KeyPackageEvent = Parameters<typeof getKeyPackage>[0];
  try {
    return getKeyPackage(event as unknown as KeyPackageEvent).cipherSuite === CIPHERSUITE;
  } catch {
    return Number(event.tags.find(([name]) => name === 'mls_ciphersuite')?.[1]) === CIPHERSUITE;
  }
}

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
    if (!isForOurGroups(event) || !isUsable(event)) continue;
    people.set(event.pubkey, [...devices, event]);
  }
  return people;
}

async function publishedPackages(
  pubkeys: readonly string[],
  relays: readonly string[]
): Promise<SignedEvent[]> {
  if (pubkeys.length === 0) return [];
  const from = await fetchUserRelays([...pubkeys], [...relays, ...LOOKUP_RELAYS]);
  const filter = { kinds: [KEY_PACKAGE_KIND], authors: [...pubkeys] };
  return fetchEvents(filter, from, { waitForAll: true });
}

export const fetchKeyPackages = async (
  pubkeys: readonly string[],
  relays: readonly string[]
): Promise<Map<string, SignedEvent[]>> => devicePackages(await publishedPackages(pubkeys, relays));

/**
 * Who of them published key packages of which none can be used any more. Those with only ones for
 * another encryption aren't among them: opening their app again changes nothing
 */
export async function withOldKeyPackages(
  pubkeys: readonly string[],
  relays: readonly string[]
): Promise<string[]> {
  const events = await publishedPackages(pubkeys, relays);
  const usable = devicePackages(events);
  return pubkeys.filter(
    (p) => !usable.has(p) && events.some((e) => e.pubkey === p && isForOurGroups(e))
  );
}
