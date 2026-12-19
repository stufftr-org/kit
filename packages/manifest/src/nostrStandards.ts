/**
 * @stufftr/manifest/nostrStandards - What the NIPs define for the kinds manifests publish (#698):
 * each kind's content format and its tags, the tags any kind may carry, and NIP-73's identifier
 * types for `i` tags. `standardsIssues` warns where a manifest leaves them; an intended extension
 * is marked with `registerNostrExtension` so it doesn't warn.
 *
 * Taken from nostr-protocol/nips (master, 2026-12-19). A kind not listed here isn't checked.
 */

/** A text's format: plain text (one line or several), Markdown (NIP-23), Djot (NIP-54), anything */
export type TextFormat = 'line' | 'plain' | 'markdown' | 'djot' | 'any';

export interface KindStandard {
  /** The NIP that defines the kind */
  nip: string;
  /** What its content holds */
  content: Exclude<TextFormat, 'line'>;
  /** The tags it defines besides the generic ones; `*`: any tag (NIP-78) */
  tags: readonly string[];
}

/** Addressable kinds (30000–39999) carry a `d` tag (NIP-01) */
const isAddressable = (kind: number) => kind >= 30000 && kind < 40000;

const CALENDAR_TAGS = ['title', 'summary', 'image', 'location', 'g', 't', 'r', 'start', 'end'];
const VIDEO_TAGS = [
  'title',
  'imeta',
  'published_at',
  'text-track',
  'content-warning',
  'alt',
  'segment',
  'origin',
];

/** Each kind manifests publish, as its NIP defines it */
export const KIND_STANDARDS: Readonly<Record<number, KindStandard>> = {
  // "a simple plaintext note … Markup languages such as markdown and HTML SHOULD NOT be used"
  1: { nip: 'NIP-10', content: 'plain', tags: ['q', 'subject'] },
  // "a `title` tag and description in the `.content`"
  20: {
    nip: 'NIP-68',
    content: 'plain',
    tags: ['title', 'imeta', 'content-warning', 'm', 'x', 'location', 'g'],
  },
  // "a summary or description on the video content"
  21: { nip: 'NIP-71', content: 'plain', tags: VIDEO_TAGS },
  22: { nip: 'NIP-71', content: 'plain', tags: VIDEO_TAGS },
  // "plaintext `.content` (no HTML, Markdown, or other formatting)"
  1111: { nip: 'NIP-22', content: 'plain', tags: ['A', 'E', 'I', 'K', 'P', 'k', 'q'] },
  // "a string text in Markdown syntax"
  30023: {
    nip: 'NIP-23',
    content: 'markdown',
    tags: ['title', 'image', 'summary', 'published_at'],
  },
  // "`content` and other `tags` can be anything or in any format"
  30078: { nip: 'NIP-78', content: 'any', tags: ['*'] },
  // "The `content` should be Djot"
  30818: { nip: 'NIP-54', content: 'djot', tags: ['title', 'summary'] },
  // "SHOULD be a description of the calendar event"
  31922: { nip: 'NIP-52', content: 'plain', tags: CALENDAR_TAGS },
  31923: {
    nip: 'NIP-52',
    content: 'plain',
    tags: [...CALENDAR_TAGS, 'start_tzid', 'end_tzid', 'D'],
  },
};

/**
 * Tags any kind may carry, by the NIP that says so: references (NIP-01), links, external IDs and
 * hashtags (NIP-24, "whenever a different meaning is not specified"), labels (NIP-32), where an
 * event comes from (NIP-48), media metadata (NIP-92), alt text (NIP-31), expiry (NIP-40), content
 * warnings (NIP-36), the `k` beside `i` tags (NIP-73), and the app that made it (NIP-89)
 */
export const GENERIC_TAGS: Readonly<Record<string, string>> = {
  e: 'NIP-01',
  p: 'NIP-01',
  a: 'NIP-01',
  r: 'NIP-24',
  i: 'NIP-24',
  t: 'NIP-24',
  L: 'NIP-32',
  l: 'NIP-32',
  proxy: 'NIP-48',
  imeta: 'NIP-92',
  alt: 'NIP-31',
  expiration: 'NIP-40',
  'content-warning': 'NIP-36',
  k: 'NIP-73',
  client: 'NIP-89',
};

/**
 * NIP-73's identifier types for `i` tags, by the prefix before the value (`isbn:…`); URLs and
 * hashtags (`#…`) have none. A blockchain's are `<chain>:tx:` and `<chain>:address:`
 */
export const NIP73_ID_TYPES: readonly string[] = [
  'isbn',
  'geo',
  'osm',
  'iso3166',
  'isan',
  'doi',
  'podcast',
];

/** Whether a tag is the kind's by its NIP or any kind's */
export const isStandardTag = (kind: number, tag: string): boolean => {
  const standard = KIND_STANDARDS[kind];
  if (!standard) return true;
  if (standard.tags.includes('*') || standard.tags.includes(tag)) return true;
  if (tag === 'd' && isAddressable(kind)) return true;
  return tag in GENERIC_TAGS;
};

/** Whether NIP-73 lists an identifier type (a prefix, e.g. `isbn`, `osm:node`, `bitcoin:tx`) */
export const isStandardIdType = (type: string): boolean => {
  const [first = '', ...rest] = type.toLowerCase().split(':');
  if (NIP73_ID_TYPES.includes(first)) return true;
  // A blockchain's transactions and addresses, with an optional chain id
  const last = rest[rest.length - 1];
  return rest.length > 0 && (last === 'tx' || last === 'address');
};

/** An intended extension of the standards: it doesn't warn */
export interface NostrExtension {
  id: string;
  /** Tags it adds, to these kinds (default any) */
  tags?: readonly { name: string; kinds?: readonly number[] }[];
  /** Identifier types it writes in `i` tags (prefixes) */
  idTypes?: readonly string[];
  /** Content formats it writes, by kind: e.g. Markdown in a wiki page */
  content?: readonly { kind: number; format: TextFormat }[];
  /** Why, as the warning would have said it */
  note?: string;
}

const extensions = new Map<string, NostrExtension>();

/** Marks an extension as intended, so the check doesn't warn about it; returns the undo */
export function registerNostrExtension(extension: NostrExtension): () => void {
  extensions.set(extension.id, extension);
  return () => {
    if (extensions.get(extension.id) === extension) extensions.delete(extension.id);
  };
}

const anyExtension = (matches: (extension: NostrExtension) => boolean): boolean =>
  [...extensions.values()].some(matches);

/** Whether an extension marks this tag on this kind as intended */
export const isExtendedTag = (kind: number, tag: string): boolean =>
  anyExtension(
    (x) => x.tags?.some((t) => t.name === tag && (!t.kinds || t.kinds.includes(kind))) === true
  );

/** Whether an extension marks this identifier type as intended */
export const isExtendedIdType = (type: string): boolean =>
  anyExtension((x) => x.idTypes?.some((t) => t.toLowerCase() === type.toLowerCase()) === true);

/** Whether an extension marks this content format of this kind as intended */
export const isExtendedContent = (kind: number, format: TextFormat): boolean =>
  anyExtension((x) => x.content?.some((c) => c.kind === kind && c.format === format) === true);

/**
 * The text formats field plugins write, by their id: a plugin that writes Markdown or text of
 * several lines says so (`registerFieldTextFormat`); others write one line
 */
const textFormats = new Map<string, TextFormat>([
  ['textarea', 'plain'],
  ['markdown', 'markdown'],
  ['wiki-article', 'djot'],
]);

/** Says which text format a field plugin writes (`plain`: several lines; `markdown`, `djot`) */
export const registerFieldTextFormat = (uiPlugin: string, format: TextFormat): void => {
  textFormats.set(uiPlugin, format);
};

/** The text format a field plugin writes (default one line) */
export const fieldTextFormat = (uiPlugin: string): TextFormat =>
  textFormats.get(uiPlugin) ?? 'line';
