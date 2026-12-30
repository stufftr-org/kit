/**
 * @stufftr/signer - A people source (#326): whose events a component shows, given as pubkeys or as
 * lists of people on Nostr that others maintain
 *
 * An entry is a pubkey (hex, `npub1…`, `nprofile1…`) or a NIP-51 list's address
 * (`30000:<pubkey>:<d-tag>`, `naddr1…`, also a follow list `3:<pubkey>:`). A list gives the people in its
 * `p` tags, and those of the lists its `a` tags name, so each moderator can keep their own:
 * several entries, or a list of lists, are the union. Private items count on the reader's own lists.
 */

import { isHex, isPubkey } from '@stufftr/core/helpers/hex';
import { decodeProfile } from '@stufftr/core/nostr/nip19';
import { type ListOptions, listAddressOf, MAX_LIST_VALUES, resolveLists } from './nostrLists';

/** Pubkeys or addresses of lists of people, one or several */
export type PeopleSource = string | readonly string[];

const entriesOf = (source: PeopleSource | undefined): string[] =>
  (typeof source === 'string' ? [source] : [...(source ?? [])])
    .map((entry) => entry.trim().replace(/^nostr:/, ''))
    .filter(Boolean);

/** Whether a source names lists (or npubs), so it must be resolved; plain pubkeys needn't be */
export const needsResolving = (source: PeopleSource | undefined): boolean =>
  typeof source === 'string' || entriesOf(source).some((entry) => !isPubkey(entry));

/**
 * A person's hex pubkey from a hex key (any case), an `npub` or `nprofile`, also as a `nostr:`
 * link or after an `@`; undefined for anything else (a list, a name)
 */
export const toPubkey = (person: string): string | undefined => {
  const value = person.trim().replace(/^(nostr:|@)/, '');
  if (isHex(value, 32)) return value.toLowerCase();
  return /^(npub|nprofile)1/.test(value) ? decodeProfile(value)?.pubkey : undefined;
};

/**
 * The pubkeys of a people source, each once (at most `MAX_LIST_VALUES`). A list that isn't found
 * gives no one: an empty answer means nobody's events, not everybody's.
 */
export async function resolvePeople(
  source: PeopleSource | undefined,
  { relays, onChange }: ListOptions = {}
): Promise<string[]> {
  const entries = entriesOf(source);
  const named = entries.flatMap((entry) => toPubkey(entry) ?? []);
  const lists = entries.filter((entry) => listAddressOf(entry));
  const all = (listed: readonly string[]) =>
    [...new Set([...named, ...listed])].slice(0, MAX_LIST_VALUES);
  if (lists.length === 0) return all([]);
  const options = { relays, ...(onChange ? { onChange: (p: string[]) => onChange(all(p)) } : {}) };
  return all(await resolveLists(lists, 'p', options));
}

/**
 * A people source from an HTML attribute: a JSON array, or entries separated by commas or spaces,
 * e.g. `authors="30000:<pubkey>:<d-tag>"`
 */
export function parsePeople(text: string | null): string[] | undefined {
  const trimmed = text?.trim();
  if (!trimmed) return undefined;
  if (!trimmed.startsWith('[')) return trimmed.split(/[\s,]+/).filter(Boolean);
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === 'string') : [];
  } catch {
    return [];
  }
}
