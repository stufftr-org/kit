/**
 * @stufftr/plugins/contractSchemas - Pieces of components' contracts (JSON Schema, for `input` and
 * `strictInput`) that the packages registering components share: plain values, an object, and a
 * list's source (the posts a feed, a gallery or an agenda shows; #696, #700).
 */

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
export const people: SchemaObject = {
  anyOf: [text, texts],
  description:
    'Pubkeys, or addresses of lists of people: `30000:<pubkey>:<name>`, or `3:<pubkey>:` for whom somebody follows; for whom the reader follows { "$template": "3:${/host/user/pubkey}:" }',
};
export const tags: SchemaObject = {
  type: 'object',
  additionalProperties: { anyOf: [text, texts] },
  description: 'Tag values by tag name, e.g. {"t": "punk"}',
};

/** Removable filters (#700): `true` locks all of them, or the names of those locked */
export const lockFilters: SchemaObject = {
  anyOf: [
    { type: 'boolean' },
    { type: 'array', items: { type: 'string', enum: [...SCOPE_FILTERS] }, uniqueItems: true },
  ],
  description:
    'Filters the reader may not remove or change: true for all, or names of authors, area, topic, calendar',
};

/** The inputs of a list's source and heading, as a feed, a gallery and an agenda take them */
export const listSourceInput = {
  label: { type: 'string', description: "The list's heading" },
  postType,
  authors: people,
  kinds: {
    type: 'array',
    items: { type: 'integer' },
    description: 'Event kinds: posts of any of them',
  },
  tags,
  manifests: { ...texts, description: 'Manifest ids: posts made with any of them' },
  links: {
    anyOf: [text, texts],
    description:
      'Addresses, event ids or i values (NIP-73) the posts link to, any of them (an entity page: `{"$state": "/host/event/links"}`)',
  },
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
