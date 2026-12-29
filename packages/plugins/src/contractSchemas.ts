/**
 * @stufftr/plugins/contractSchemas - Pieces of components' contracts (JSON Schema, for `input` and
 * `strictInput`) that the packages registering components share: plain values, an object, and a
 * list's source (the posts a feed, a gallery or an agenda shows; #696, #700).
 */

import { GEOHASH_PATTERN } from '@stufftr/core/helpers/geohash';
import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { SCOPE_FILTERS } from '@stufftr/manifest/listScope';

/** A schema as an object (never `true`/`false`), so a contract can spread and extend it */
export type SchemaObject = { readonly [keyword: string]: unknown };

export const text: SchemaObject = { type: 'string' };
export const flag: SchemaObject = { type: 'boolean' };
export const texts: SchemaObject = { type: 'array', items: text };

/** A strict object of these properties (`required`: those it must have) */
export const schemaObject = (
  properties: Record<string, JsonSchema>,
  required: string[] = []
): SchemaObject => ({
  type: 'object',
  additionalProperties: false,
  properties,
  ...(required.length > 0 ? { required } : {}),
});

/**
 * A component that draws posts: `false` turns off reading their post types from the relays those
 * name (`StrPost`'s `manifestRelays`); a page with its relays off turns it off for what it places
 */
export const manifestRelays: SchemaObject = {
  ...flag,
  description: "false: its posts don't read their post types from the relays those name",
};

export const postType: SchemaObject = {
  type: 'string',
  description: "A post type: its manifest's address (30078:<pubkey>:stufftr:<id>)",
};
export const tags: SchemaObject = {
  type: 'object',
  additionalProperties: { anyOf: [text, texts] },
  description: 'Tag values by tag name, e.g. {"t": "punk"}',
};

/** The values on a Nostr list (#1031) */
const listRef: SchemaObject = {
  ...schemaObject({ $list: { anyOf: [text, texts] } }, ['$list']),
  description:
    'What is on a Nostr list, by its address (30000:… people, 30003:… bookmarks, 31924:… a calendar, 3:<pubkey>: whom somebody follows), and on the lists on it',
};

/** One value, a list's, or several of both */
export const values = (description: string): SchemaObject => ({
  anyOf: [text, listRef, { type: 'array', items: { anyOf: [text, listRef] } }],
  description,
});

const links = (rest: string): SchemaObject =>
  values(`What the posts link to, any of them: addresses, event ids or i values (NIP-73)${rest}`);

const manifests: SchemaObject = {
  ...texts,
  description: 'Manifest ids: posts made with any of them',
};

const kinds: SchemaObject = {
  type: 'array',
  items: { type: 'integer' },
  description: 'Event kinds: posts of any of them',
};

export const place: SchemaObject = {
  ...schemaObject({
    near: {
      type: 'string',
      pattern: GEOHASH_PATTERN,
      description: "Its geohash, e.g. a city's",
    },
    radius: {
      type: 'number',
      exclusiveMinimum: 0,
      description: 'How far from `near`, in km (default 25)',
    },
    names: {
      anyOf: [text, texts],
      description:
        'Its names, e.g. ["Prague", "Praha"]: also posts without coordinates that have one as a topic or in their location',
    },
    venues: {
      anyOf: [text, texts],
      description: 'Only posts whose location says one of these venues there',
    },
  }),
  description: 'Only posts around this place, or naming it',
};

const time = (description: string): SchemaObject => ({ type: 'integer', description });

/** Nostr filters (NIP-01) with our keys (`PostFilter`, #1028); `more`: a component's own keys */
export const filtersInput = (more: Record<string, JsonSchema> = {}): SchemaObject => ({
  type: 'array',
  items: {
    ...schemaObject({
      authors: values('Whose posts: pubkeys, or a list of people'),
      kinds,
      ids: values('Event ids'),
      since: time('From this time on (Unix seconds)'),
      until: time('Up to this time (Unix seconds)'),
      search: { ...text, description: 'A text (NIP-50, on relays that offer it)' },
      addresses: values("Events by address, or a list's, e.g. of calendars"),
      links: links(', or a list of any of these'),
      postType,
      manifests,
      place,
      ...more,
    }),
    patternProperties: {
      '^#[a-zA-Z]$': values('Tag values, any of them, e.g. "#t": ["punk"]'),
    },
  },
  description:
    'Nostr filters: posts matching any of them; in one filter everything has to match, e.g. [{"authors": {"$list": "30000:<pubkey>:<d>"}}, {"#t": ["punk"]}]',
});

/** Removable filters (#700): `true` locks all of them, or the names of those locked */
export const lockFilters: SchemaObject = {
  anyOf: [
    { type: 'boolean' },
    { type: 'array', items: { type: 'string', enum: [...SCOPE_FILTERS] }, uniqueItems: true },
  ],
  description:
    'Filters the reader may not remove or change: true for all, or names of authors, area (the place), topic, calendar, links, rsvp (who is going), postType',
};

/** The inputs of a list's source and heading, as a feed, a gallery and an agenda take them */
export const listSourceInput = {
  label: { type: 'string', description: "The list's heading" },
  postType,
  filters: filtersInput(),
  place,
  kinds,
  manifests,
  links: links(' (an entity page: `{"$state": "/host/event/links"}`)'),
  relays: {
    ...texts,
    description: "Relay URLs it reads from; default: the authors' relays (NIP-65) and the app's",
  },
  lockFilters,
} satisfies Record<string, JsonSchema>;

/** A list's posts as previews (#801), in boxes of this size */
export const previewSizeInput = {
  itemHeight: {
    type: 'integer',
    minimum: 32,
    maximum: 1000,
    description:
      "Shows each post in a box this high (px): its fields in the order of the post type's `preview`, those that fit; a press opens it in full. Without it, posts are shown as usual",
  },
  itemWidth: {
    type: 'integer',
    minimum: 96,
    maximum: 2000,
    description:
      'With `itemHeight`: boxes at least this wide (px) beside each other, never wider than the screen; without it one under another',
  },
};
