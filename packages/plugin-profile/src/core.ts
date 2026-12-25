/**
 * @stufftr/plugin-profile - Core
 *
 * A people field: who takes part, each with an optional role. Written as `p` tags,
 * `["p", <pubkey>, <relay hint>, <role>]` (NIP-52 event participants; without a role, a plain
 * mention). No DOM dependencies — safe for SSR/Node.
 */

import { pictureUrl } from '@stufftr/core/helpers/url';
import { isPubkey } from '@stufftr/core/helpers/hex';
import { checked } from '@stufftr/plugins/checks';
import { schemaNumber } from '@stufftr/manifest/valueSchema';
import type { CompletionAction, ExtractAction, ResolveAction } from '@stufftr/plugins/actions';
import { profileInput } from './input';
import { decodeProfile, encodeNpub } from '@stufftr/core/nostr/nip19';
import { toPubkey } from '@stufftr/signer';
import type {
  FieldPlugin,
  PostField,
  Result,
  TextCompletion,
  ValidationError,
} from '@stufftr/plugins/types';
import { parseProfileJson, profileJsonSchema } from './profileJson';
import { findPeople } from './people';
import { personDetail, profileName } from './search';
import { profileConsent } from './consent';

/** A person in a people field */
export interface Person {
  /** Hex public key */
  pubkey: string;
  /** What they do, e.g. `speaker` or `host` */
  role?: string;
  /** A relay that has their profile */
  relay?: string;
}

const isPerson = (value: unknown): value is Person =>
  typeof value === 'object' &&
  value !== null &&
  typeof Reflect.get(value, 'pubkey') === 'string' &&
  isPubkey(Reflect.get(value, 'pubkey'));

/** The people in a field's value (a person or a list); anything else is left out */
export const peopleOf = (value: unknown): Person[] =>
  (Array.isArray(value) ? value : [value]).filter(isPerson);

/**
 * The person someone typed or pasted: an `npub`, an `nprofile` (with its first relay hint), a
 * hex key, or one of those after `nostr:`; undefined for anything else (e.g. a name to search)
 */
export const personFromText = (text: string): Person | undefined => {
  const pubkey = toPubkey(text);
  if (!pubkey) return undefined;
  // An nprofile's first relay hint
  const [relay] = decodeProfile(text.trim().replace(/^(nostr:|@)/, ''))?.relays ?? [];
  return relay ? { pubkey, relay } : { pubkey };
};

/** The roles a field offers (`input?.roles`), e.g. `['host', 'speaker']` */
export const fieldRoles = (field: PostField | undefined): string[] => {
  const roles = field?.input?.roles;
  return Array.isArray(roles) ? roles.filter((r): r is string => typeof r === 'string') : [];
};

/** A person's `p` tag: relay and role only as far as needed */
export const personTag = (person: Person): [string, ...string[]] => {
  if (person.role) return ['p', person.pubkey, person.relay ?? '', person.role];
  return person.relay ? ['p', person.pubkey, person.relay] : ['p', person.pubkey];
};

/** The people in an event's `p` tags, each once (its first tag) */
export const peopleFromTags = (tags: string[][], tagName = 'p'): Person[] => {
  const seen = new Set<string>();
  const people: Person[] = [];
  for (const [name, pubkey, relay, role] of tags) {
    if (name !== tagName || !isPubkey(pubkey) || seen.has(pubkey)) continue;
    seen.add(pubkey);
    people.push({ pubkey, ...(relay ? { relay } : {}), ...(role ? { role } : {}) });
  }
  return people;
};

/** `people` with `person` added (or its role updated, when they're already there) */
export const withPerson = (people: Person[], person: Person): Person[] =>
  people.some((p) => p.pubkey === person.pubkey)
    ? people.map((p) => (p.pubkey === person.pubkey ? { ...p, ...person } : p))
    : [...people, person];

export const withoutPerson = (people: Person[], pubkey: string): Person[] =>
  people.filter((p) => p.pubkey !== pubkey);

/** The people mentioned in a text: its `nostr:npub…` and `nostr:nprofile…` references */
export const mentionsIn = (text: string): Person[] => {
  const people: Person[] = [];
  for (const [, entity = ''] of text.matchAll(/nostr:((?:npub1|nprofile1)[02-9ac-hj-np-z]+)/gi)) {
    const person = personFromText(entity);
    if (person && !people.some((p) => p.pubkey === person.pubkey)) people.push(person);
  }
  return people;
};

/** A mention completion: the profile's name, inserting its `nostr:npub…` */
export const mentionCompletion = (
  pubkey: string,
  profile: {
    name?: string;
    display_name?: string;
    picture?: string;
    nip05?: string;
    lud16?: string;
  }
): TextCompletion | undefined => {
  const npub = encodeNpub(pubkey);
  if (!npub) return undefined;
  const label = profileName(pubkey, profile);
  return {
    label,
    insert: `nostr:${npub}`,
    showAs: `@${label}`,
    detail: personDetail(pubkey, profile),
    ...(pictureUrl(profile.picture) ? { image: pictureUrl(profile.picture) } : {}),
  };
};

const searchRelaysOf = (field: PostField): string[] | undefined => {
  const relays = field.input?.searchRelays;
  return Array.isArray(relays)
    ? relays.filter((r): r is string => typeof r === 'string')
    : undefined;
};

const invalid = (field: PostField, message: string, code: string) => ({
  success: false as const,
  error: { field: field.id, message, code },
});

// ── Plugin definition ───────────────────────────────────────────────

export const profilePlugin: FieldPlugin = {
  input: profileInput,
  id: 'profile',
  consent: profileConsent,
  type: 'profile[]',

  check: checked((value: unknown, field: PostField): Result<void, ValidationError> => {
    const items = Array.isArray(value) ? value : [value];
    if (!items.every(isPerson))
      return invalid(field, 'Pick people from the list', 'INVALID_PERSON');
    const max = schemaNumber(field, 'maxItems');
    if (typeof max === 'number' && items.length > max) {
      return invalid(field, `At most ${max} people`, 'TOO_MANY_PEOPLE');
    }
    return { success: true, data: undefined };
  }),

  formatValue: (value: unknown): string =>
    peopleOf(value)
      .map((p) => (p.role ? `${p.pubkey.slice(0, 8)} (${p.role})` : p.pubkey.slice(0, 8)))
      .join(', '),

  /** People as `{ name, role }`; a name only with exactly one profile of that name (`profileJson.ts`) */
  jsonSchema: profileJsonSchema,

  /** The tags come whole from extraTags (relay and role need more than a value) */
  serializeValue: (): string => '',

  extraTags: (value: unknown): [string, ...string[]][] => peopleOf(value).map(personTag),

  resolveFromTags: (tags: string[][], field: PostField): unknown => {
    const target = field.mapTo[0];
    return peopleFromTags(tags, target?.tagName ?? 'p');
  },
};

/** The people mentioned in the text the field is attached to, besides those picked */
export function mentionsFromText(
  formData: Record<string, unknown>,
  field: PostField,
  from?: string
): Record<string, unknown> {
  const text = from ? formData[from] : undefined;
  if (typeof text !== 'string') return {};
  const people = mentionsIn(text).reduce(withPerson, peopleOf(formData[field.id]));
  return people.length > 0 ? { [field.id]: people } : {};
}

/**
 * The field actions of people fields (#598): the people mentioned in the text the field is
 * attached to; typing `@` and a name there searches profiles and inserts the picked one as
 * `nostr:npub…` (NIP-27); names read from JSON become profiles (`profileJson.ts`)
 */
export const profileActions: [ExtractAction, CompletionAction, ResolveAction] = [
  {
    id: 'profile-mentions',
    label: 'People mentioned in the text',
    field: 'profile',
    trigger: 'input',
    run: ({ formData, field, from }) => mentionsFromText(formData, field, from),
  },
  {
    id: 'profile-mention-completion',
    label: 'Mention someone',
    field: 'profile',
    trigger: 'completion',
    prefix: '@',
    run: async ({ query, field }): Promise<TextCompletion[]> => {
      const searchRelays = searchRelaysOf(field);
      const found = await findPeople(query, searchRelays ? { searchRelays } : {});
      return found.flatMap(({ pubkey, profile }) => mentionCompletion(pubkey, profile) ?? []);
    },
  },
  {
    id: 'profile-resolve',
    label: 'Find people by name',
    field: 'profile',
    trigger: 'resolve',
    run: ({ value, field }) => parseProfileJson(value, field),
  },
];
