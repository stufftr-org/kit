/** What a QR code of a person says, and whose a scanned one is (#502) */

import { encodeNprofile } from '@stufftr/core/nostr/nip19';
import { getPublishRelays } from '@stufftr/signer';
import { type Person, personFromText } from './core';

/**
 * `nostr:nprofile1…` with up to three relays they write to, so the app that scans it finds their
 * posts; undefined for anything but a public key
 */
export async function profileQrText(
  pubkey: string,
  relays?: string[]
): Promise<string | undefined> {
  const entity = encodeNprofile(pubkey, await getPublishRelays(pubkey, relays).catch(() => []));
  return entity && `nostr:${entity}`;
}

/** The person a scanned text names: a key, a `nostr:` link, or a web link that has one in it */
export function personInText(text: string): Person | undefined {
  const [entity] = /(?:npub|nprofile)1[02-9ac-hj-np-z]+/i.exec(text) ?? [];
  return personFromText(text) ?? (entity ? personFromText(entity) : undefined);
}
