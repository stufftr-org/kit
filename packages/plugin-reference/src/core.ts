/**
 * @stufftr/plugin-reference - Core
 *
 * Extracts external links (r tags) and nostr identity references (p/q/a tags)
 * from an attached field's value. Designed to attach to another field via
 * the PostField.attachTo property.
 *
 * The value is a list (`string[]`, #651): an `https://` URL or a NIP-21 URI
 * (`nostr:npub1…`, `nostr:nprofile1…`, `nostr:note1…`, `nostr:nevent1…`, `nostr:naddr1…`)
 * per reference; the tags follow from each item.
 *
 * No DOM dependencies — safe for SSR/Node.
 */

import { referenceInput } from './input';
import type { ExtractAction } from '@stufftr/plugins/actions';
import type { FieldPlugin, PostField } from '@stufftr/plugins/types';
import { nip19 } from 'nostr-tools';

export interface ReferencePluginConfig {
  /**
   * URL deduplication strategy (default: 'normalized').
   * - 'exact': match raw URL strings
   * - 'normalized': match after stripping tracking params
   * - 'origin-path': match by origin + pathname only (ignores query string)
   */
  urlDedupeMode?: 'exact' | 'normalized' | 'origin-path';
}

/**
 * The value before list types (#651): the references grouped by tag, stored as a JSON
 * string. Read back as a list (`referenceList`).
 */
export interface ReferenceValue {
  urls: string[];
  p: string[]; // pubkeys from npub/nprofile mentions
  q: string[]; // event IDs from note/nevent quotes
  a: string[]; // addr values (kind:pubkey:d) from naddr references
}

// ── URL helpers ──────────────────────────────────────────────────────────────

const TRACKING_PARAM_RE = /^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$|ref$|ref_src$)/i;

const trimTrailingPunctuation = (url: string): string => {
  let s = url;
  while (/[.,!?;:]$/.test(s)) s = s.slice(0, -1);
  while (s.endsWith(')') && (s.match(/\(/g)?.length ?? 0) < (s.match(/\)/g)?.length ?? 0)) {
    s = s.slice(0, -1);
  }
  return s;
};

export const normalizeExternalUrl = (rawUrl: string): string => {
  const match = rawUrl.match(/^(https?):(\/\/[^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i);
  if (!match) return rawUrl;

  const scheme = match[1].toLowerCase();
  let authority = match[2].toLowerCase();
  const path = match[3] || '';
  const query = match[4] || '';

  // Strip default ports
  authority = authority.replace(/:443$/, scheme === 'https' ? '' : ':443');
  authority = authority.replace(/:80$/, scheme === 'http' ? '' : ':80');

  // Strip tracking query params
  const cleanQuery = query
    ? query
        .slice(1)
        .split('&')
        .filter(Boolean)
        .filter((p) => !TRACKING_PARAM_RE.test(p.split('=')[0] ?? ''))
        .join('&')
    : '';

  return `${scheme}:${authority}${path || '/'}${cleanQuery ? `?${cleanQuery}` : ''}`;
};

const urlDedupeKey = (
  normalized: string,
  mode: ReferencePluginConfig['urlDedupeMode'] = 'normalized'
): string => {
  if (mode === 'origin-path') {
    const m = normalized.match(/^(https?:\/\/[^/?#]+\/[^?#]*)/);
    return m ? m[1] : normalized;
  }
  return normalized; // 'normalized' and 'exact' both use normalized here; exact deduped separately
};

const extractUrls = (
  content: string,
  dedupeMode: ReferencePluginConfig['urlDedupeMode'] = 'normalized'
): string[] => {
  const matches = content.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  const result: string[] = [];
  const seen = new Set<string>();

  for (const raw of matches) {
    const trimmed = trimTrailingPunctuation(raw);
    if (!trimmed) continue;
    const normalized = normalizeExternalUrl(trimmed);
    const key = dedupeMode === 'exact' ? trimmed : urlDedupeKey(normalized, dedupeMode);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
  }

  return result;
};

// ── Nostr identifier helpers ─────────────────────────────────────────────────

const NOSTR_REF =
  /(?:\bnostr:)?((?:npub1|nprofile1|note1|nevent1|naddr1)[023456789acdefghjklmnpqrstuvwxyz]+)/gi;

/** The tag a Nostr identifier (bech32, without `nostr:`) stands for: `p`, `q` or `a` */
const nostrTag = (id: string): [string, string] | undefined => {
  try {
    const decoded = nip19.decode(id);
    if (decoded.type === 'npub') return ['p', decoded.data];
    if (decoded.type === 'nprofile') return ['p', decoded.data.pubkey];
    if (decoded.type === 'note') return ['q', decoded.data];
    if (decoded.type === 'nevent') return ['q', decoded.data.id];
    if (decoded.type === 'naddr') {
      return ['a', `${decoded.data.kind}:${decoded.data.pubkey}:${decoded.data.identifier}`];
    }
  } catch {
    // a malformed identifier
  }
  return undefined;
};

/** The tag of one item: `r` for a URL, `p`/`q`/`a` for a Nostr URI; undefined for anything else */
export const referenceTag = (item: string): [string, string] | undefined => {
  if (/^https?:\/\//i.test(item)) return ['r', item];
  return item.toLowerCase().startsWith('nostr:')
    ? nostrTag(item.slice(6).toLowerCase())
    : undefined;
};

const extractNostrRefs = (content: string): string[] =>
  [...content.matchAll(NOSTR_REF)]
    .map((m) => (m[1] ?? '').toLowerCase())
    .filter((id) => nostrTag(id))
    .map((id) => `nostr:${id}`);

// ── Value codec ──────────────────────────────────────────────────────────────

/** A value from before list types (`{ urls, p, q, a }` as JSON) as items */
const fromGrouped = (grouped: Partial<ReferenceValue>): string[] => {
  const encodeA = (addr: string) => {
    const [kind, pubkey, ...d] = addr.split(':');
    const identifier = d.join(':');
    return pubkey ? nip19.naddrEncode({ kind: Number(kind), pubkey, identifier }) : undefined;
  };
  const nostr = (encode: () => string | undefined) => {
    try {
      const id = encode();
      return id ? [`nostr:${id}`] : [];
    } catch {
      return [];
    }
  };
  return [
    ...(grouped.urls ?? []),
    ...(grouped.p ?? []).flatMap((pk) => nostr(() => nip19.npubEncode(pk))),
    ...(grouped.q ?? []).flatMap((id) => nostr(() => nip19.noteEncode(id))),
    ...(grouped.a ?? []).flatMap((addr) => nostr(() => encodeA(addr))),
  ];
};

/**
 * The field's items from any stored shape: a list, one item, or the JSON string of a value
 * from before list types (#651)
 */
export const referenceList = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.filter((item): item is string => typeof item === 'string');
  if (typeof raw !== 'string' || !raw.trim()) return [];
  if (!raw.startsWith('{')) return [raw];
  try {
    return fromGrouped(JSON.parse(raw) as Partial<ReferenceValue>);
  } catch {
    return [];
  }
};

/** The URL to add from what was typed; undefined when it isn't an http(s) URL or is there already */
export const urlToAdd = (draft: string, items: string[]): string | undefined => {
  const raw = draft.trim();
  if (!raw) return undefined;
  const url = normalizeExternalUrl(raw);
  return /^https?:\/\//i.test(url) && !items.includes(url) ? url : undefined;
};

/** What makes two items the same reference: the URL's key, else the tag it stands for */
const itemKey = (item: string, mode: ReferencePluginConfig['urlDedupeMode']): string => {
  const tag = referenceTag(item);
  if (tag?.[0] === 'r') return `r:${urlDedupeKey(normalizeExternalUrl(item), mode)}`;
  return tag ? tag.join(':') : item;
};

/** The URLs and Nostr references of the text the field is attached to, added to its value */
export function referencesFromText(
  formData: Record<string, unknown>,
  field: PostField,
  from?: string
): Record<string, unknown> {
  const config = (field.input as ReferencePluginConfig) ?? {};
  if (!from) return {};
  const content = typeof formData[from] === 'string' ? (formData[from] as string) : '';
  if (!content) return {};
  const existing = referenceList(formData[field.id]);
  const dedupeMode = config.urlDedupeMode ?? 'normalized';
  const seen = new Set(existing.map((item) => itemKey(item, dedupeMode)));
  const found = [...extractUrls(content, dedupeMode), ...extractNostrRefs(content)].filter(
    (item) => {
      const key = itemKey(item, dedupeMode);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }
  );
  return found.length ? { [field.id]: [...existing, ...found] } : {};
}

/** The field actions of reference fields (#598): links and Nostr references from the text */
export const referenceActions: [ExtractAction] = [
  {
    id: 'reference-extract',
    label: 'Links from the text',
    field: 'reference',
    trigger: 'input',
    run: ({ formData, field, from }) => referencesFromText(formData, field, from),
  },
];

// ── Plugin ────────────────────────────────────────────────────────────────────

export const referencePlugin: FieldPlugin = {
  input: referenceInput,
  id: 'reference',
  type: 'string[]',

  /**
   * Return '' to suppress coordinator's default tag emission for this field.
   * All tags (r, p, q, a) are emitted via extraTags instead.
   */
  serializeValue: () => '',

  validate: () => ({ success: true, data: undefined }),

  /** An `r`, `p`, `q` or `a` tag per item */
  extraTags: (value): [string, ...string[]][] =>
    referenceList(value).flatMap((item) => {
      const tag = referenceTag(item);
      return tag ? [tag] : [];
    }),

  formatValue: (value): string => referenceList(value).join(', '),

  deserializeValue: (raw) => referenceList(raw),
};
