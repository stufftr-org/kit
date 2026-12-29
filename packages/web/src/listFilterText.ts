/**
 * What <str-list-filters> says about a filter's values (#700): a list's name, a topic, a place, who
 * goes to it, a post type's name.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { type ListPlace, listRefsOf, strings } from '@stufftr/manifest/listFilters';
import type { ScopeCondition } from '@stufftr/manifest/listScope';
import { getManifest } from '@stufftr/manifest/registered';
import { knownPublicKey } from '@stufftr/signer';
import type { ListFiltersMessages } from './listFiltersMessages';

/** NIP-52's answers of someone who goes, or may */
export const GOING = ['accepted', 'tentative'] as const;

/** A place in short: its names, else its geohash */
const placeText = ({ names, near, venues }: ListPlace): string =>
  [strings(venues).join(' / '), strings(names).join(' / ') || near].filter(Boolean).join(', ');

/** An address's name (its `d` tag), a key's start, the reader */
const nameText = (value: string, m: ListFiltersMessages): string => {
  const me = knownPublicKey();
  if (me && value === me) return m.you;
  const { kind, pubkey, d } = parseAddress(value) ?? {};
  if (kind === 3 && pubkey === me) return m.youFollow;
  if (d) return d;
  return value.length > 16 ? `${value.slice(0, 12)}…` : value;
};

/** Which answers: going, maybe, or both */
export const statusText = (status: readonly string[], m: ListFiltersMessages): string =>
  status.map((one) => m.answers[one] ?? one).join(` ${m.or} `);

/** The answers an `rsvp` asks for: going or maybe, if it names none */
export const answersOf = (value: unknown): readonly string[] => {
  const status = strings((value as { status?: unknown }).status);
  return status.length > 0 ? status : GOING;
};

const rsvpText = (value: unknown, m: ListFiltersMessages): string => {
  const { authors } = value as { authors?: unknown };
  const who = [...strings(authors), ...listRefsOf(authors)].map((one) => nameText(one, m));
  return `${who.join(', ')} (${statusText(answersOf(value), m)})`;
};

const postTypeText = (value: string, m: ListFiltersMessages): string =>
  getManifest(value)?.metadata?.name ?? nameText(value, m).replace(/^stufftr:/, '');

/** A condition's value in short */
export function filterText(
  { name, key }: Pick<ScopeCondition, 'name' | 'key'>,
  value: unknown,
  m: ListFiltersMessages
): string {
  if (key === 'place') return placeText(value as ListPlace);
  const lists = listRefsOf(value);
  if (lists.length > 0) return lists.map((list) => nameText(list, m)).join(', ');
  if (name === 'rsvp') return rsvpText(value, m);
  if (name === 'postType') return postTypeText(String(value), m);
  if (name === 'time') {
    const day = new Date(Number(value) * 1000).toLocaleDateString();
    return key === 'since' ? m.since(day) : m.until(day);
  }
  return name === 'topic' ? `#${value}` : nameText(String(value), m);
}
