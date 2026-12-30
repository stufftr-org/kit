/**
 * The private part of the reader's own lists (NIP-51): tags in the event's content, encrypted to
 * themselves, which only their signer can open (#326)
 */

import type { SignedEvent } from './index';
import { knownPublicKey, onKnownPublicKeyChange } from './knownPubkey';
import { pageSigner, pageSignerEncrypts } from './pageSigner';

type Tags = SignedEvent['tags'];

/** A follow list's content was once its relays; `?iv=` marks NIP-04, which isn't read */
const hasPrivatePart = ({ kind, content }: SignedEvent): boolean =>
  kind !== 3 && content !== '' && !content.includes('?iv=');

const parseTags = (json: string): Tags => {
  const tags: unknown = JSON.parse(json);
  const isTag = (tag: unknown): tag is Tags[number] =>
    Array.isArray(tag) && tag.length > 0 && tag.every((part) => typeof part === 'string');
  return Array.isArray(tags) ? tags.filter(isTag) : [];
};

// Module state: each version of a list is opened once, so a signer that asks does it once. A
// refusal stands until the page loads again
const opened = new Map<string, Promise<Tags>>();

const open = (list: SignedEvent): Promise<Tags> => {
  const known = opened.get(list.id);
  if (known) return known;
  const tags = pageSigner().nip44.decrypt(list.pubkey, list.content).then(parseTags);
  const safe = tags.catch((): Tags => []);
  opened.set(list.id, safe);
  return safe;
};

/** Whether the reader is known to be the list's author, and their signer can open it */
const canOpen = (list: SignedEvent): boolean =>
  hasPrivatePart(list) && knownPublicKey() === list.pubkey && pageSignerEncrypts();

/** The tags in a list's private part; none for a list of someone else, or when nobody is known */
export const privateTags = async (list: SignedEvent): Promise<Tags> =>
  canOpen(list) ? open(list) : [];

/** Calls `then` with a list's private tags once they can be read, also when the reader signs in later */
export function whenPrivateTags(list: SignedEvent, then: (tags: Tags) => void): void {
  if (!hasPrivatePart(list)) return;
  if (canOpen(list)) {
    void open(list).then(then);
    return;
  }
  const stop = onKnownPublicKeyChange(() => {
    if (!canOpen(list)) return;
    stop();
    void open(list).then(then);
  });
}
