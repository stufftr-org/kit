/**
 * @stufftr/plugin-profile - People as a search, for a box that takes searches (`<str-search-box>`
 * of `@stufftr/ui`), alone or beside others. First those the user knows and follows (`nearPeople`),
 * then found by name (`searchProfiles`); a pasted npub, nprofile or hex key is that person. No UI
 */

import { pictureUrl } from '@stufftr/core/helpers/url';
import type { NostrProfile } from '@stufftr/signer';
import { personFromText } from './core';
import { nearPeople, type PeopleSources } from './people';
import { type FoundProfile, personDetail, profileName, searchProfiles } from './search';

/** The search's id: a result's id is the person's public key */
export const PEOPLE_SEARCH = 'people';

/** A person found, as a result: what tells them apart as `note`, how the user knows them as `mark` */
export interface PersonResult {
  id: string;
  label: string;
  note?: string;
  picture?: string;
  mark?: string;
  profile?: NostrProfile;
}

export interface PeopleSearchOptions extends PeopleSources {
  /** What it finds; default "People" */
  label?: string;
  /** Pubkeys not offered (e.g. those already picked) */
  exclude?: readonly string[];
  /** Offer the user themselves (`self`), first, under this name (e.g. "Note to self") */
  selfLabel?: string;
  /** Marks the people of `known`; default "Known" */
  knownLabel?: string;
  /** Marks those the user follows; default "Following" */
  followsLabel?: string;
}

const SHOWN = 12;

export function peopleSearch(options: PeopleSearchOptions = {}) {
  const { self, selfLabel, searchRelays, known = [] } = options;
  const excluded = new Set(options.exclude);
  const marks = {
    known: options.knownLabel ?? 'Known',
    follows: options.followsLabel ?? 'Following',
  };
  const results = (people: readonly FoundProfile[]): PersonResult[] =>
    people
      .filter(({ pubkey }) => !excluded.has(pubkey))
      .map(({ pubkey, profile, relation }) => {
        const picture = pictureUrl(profile.picture);
        return {
          id: pubkey,
          label: profileName(pubkey, profile),
          note: personDetail(pubkey, profile),
          profile,
          ...(picture ? { picture } : {}),
          ...(relation ? { mark: marks[relation] } : {}),
        };
      });
  const selves = (query: string): PersonResult[] =>
    self &&
    selfLabel &&
    !excluded.has(self) &&
    selfLabel.toLowerCase().includes(query.trim().toLowerCase())
      ? [{ id: self, label: selfLabel, mark: '' }]
      : [];
  return {
    id: PEOPLE_SEARCH,
    label: options.label ?? 'People',
    near: async (query: string): Promise<readonly PersonResult[]> => {
      const limit = SHOWN + excluded.size;
      const near = await nearPeople(query, { ...options, known, limit });
      return [...selves(query), ...results(near)];
    },
    search: async (
      query: string,
      show?: (found: readonly PersonResult[]) => void
    ): Promise<readonly PersonResult[]> => {
      const onFound = show ? { onFound: (found: FoundProfile[]) => show(results(found)) } : {};
      const relays = searchRelays ? { relays: searchRelays } : {};
      return results(await searchProfiles(query, { ...relays, ...onFound }));
    },
    exact: (query: string): PersonResult | undefined => {
      const pubkey = personFromText(query)?.pubkey;
      return pubkey ? { id: pubkey, label: profileName(pubkey) } : undefined;
    },
  };
}
