/**
 * @stufftr/manifest/formatDefs - The shared definitions of our types (#557 item 29)
 *
 * One JSON Schema document: a field `type` that isn't a JSON Schema type (`geo`, `ref`, `date`,
 * `profile`) expands to a `$ref` into it; each is one value (a list type, `ref[]`, is an array of
 * them). It ships with the code and is registered locally: its
 * `$id` is only a name, nothing is fetched. It is versioned with the format (`format: 2`) and part of
 * the format spec (#560), so other languages expand identically. Patterns check the shape only;
 * deeper checks (decoding an naddr) stay in the plugins. A plugin that brings a type registers its
 * own document the same way (`registerSchemaDocument`).
 */

import { GEOHASH_PATTERN } from '@stufftr/core/helpers/geohash';
import { registerSchemaDocument } from './schemaValidation';

/** The `$id` of the format's shared definitions */
export const FORMAT_DEFS_ID = 'https://stufftr.org/format/2/defs';

/** A `$ref` to one of the shared definitions */
export const formatDef = (name: string): { $ref: string } => ({
  $ref: `${FORMAT_DEFS_ID}#/$defs/${name}`,
});

const nonBlank = { type: 'string', pattern: '\\S' };
const hexKey = { type: 'string', pattern: '^[0-9a-f]{64}$' };
const geohash = { type: 'string', pattern: GEOHASH_PATTERN };
const page = {
  type: 'object',
  required: ['pubkey', 'dTag'],
  properties: { pubkey: hexKey, dTag: nonBlank },
};
const person = { type: 'object', required: ['pubkey'], properties: { pubkey: hexKey } };

export const FORMAT_DEFS = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: FORMAT_DEFS_ID,
  $defs: {
    /** A geohash (NIP-52 `g`) */
    geohash,
    /** A place: a geohash, or an object with one (a venue), or with its page or an id (a linked venue) */
    geo: {
      anyOf: [
        geohash,
        { type: 'object', required: ['geohash'], properties: { geohash } },
        { type: 'object', required: ['wikiEntity'], properties: { wikiEntity: page } },
        { type: 'object', required: ['osmType', 'osmId'] },
        { type: 'object', required: ['googlePlaceId'] },
        { type: 'object', required: ['googleCid'] },
      ],
    },
    /** An addressable event's address (`kind:pubkey:d-tag`) */
    address: { type: 'string', pattern: '^[0-9]+:[0-9a-f]{64}:' },
    /** A NIP-19 `naddr` */
    naddr: { type: 'string', pattern: '^naddr1[02-9ac-hj-np-z]+$' },
    /** A reference: text naming it (an address), or a picked entity */
    ref: { anyOf: [nonBlank, { type: 'object' }] },
    /** A date or a time: `{ start, end?, tzid? }` (the date plugin checks the dates) */
    date: {
      type: 'object',
      required: ['start'],
      properties: { start: nonBlank, end: { type: 'string' }, tzid: { type: 'string' } },
    },
    /** A person: `{ pubkey, relay?, role? }` with a hex pubkey (people: `profile[]`) */
    person,
    profile: person,
  },
} as const;

// Module state: registered once, when the format's code loads
registerSchemaDocument(FORMAT_DEFS);
