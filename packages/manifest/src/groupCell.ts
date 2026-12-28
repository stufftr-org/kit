/**
 * @stufftr/manifest/groupCell - One value in a group's table (`groupTable`), both ways: text any
 * client shows readably, read back to the value
 *
 * An enum option by its label, pages and people as `nostr:` references, an entity without a page
 * by its name and links, dates in ISO 8601, lists separated by commas. Other values as their
 * plugin writes them in a tag (`CellCodec`), else as JSON. Line breaks become spaces.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { decodeNaddr, decodeProfile, encodeNaddr, encodeNpub } from '@stufftr/core/nostr/nip19';
import { fieldOptionLabel, matchFieldOption } from './enumOptions';
import {
  entityFromAddress,
  entityFromName,
  type NamedRef,
  namedRef,
  refAddress,
} from './refValues';
import type { PostField } from './types';
import { baseType, isListField } from './valueSchema';

/** How a kind's content writes cells: plugins' values, escaping, and links of its own */
export interface CellCodec {
  /** A value as its plugin writes it in a tag (`serializeValue`) */
  serialize?: (value: unknown, field: PostField) => string | undefined;
  /** The value of a plugin's text (`deserializeValue`) */
  deserialize?: (text: string, field: PostField) => unknown;
  /** How a role's line names a value without a page (`roleLines`); default: `namedRef` */
  nameOf?: (value: unknown, field: PostField) => NamedRef | undefined;
  /** Plain text so it stays text in the kind's markup; default: pipes and backslashes */
  escape?: (text: string) => string;
  /** A referenced entity in the kind's own link syntax (a wiki page's `[name][d-tag]`) */
  writeRef?: (value: unknown, field: PostField) => string | undefined;
  readRef?: (text: string) => unknown;
}

/** Backslashes before punctuation and pipes: what Markdown and Djot read as something else */
const escapePlain = (text: string): string => text.replace(/\\(?=[!-/:-@[-`{-~]|$)|\|/g, '\\$&');

const unescaped = (text: string): string => text.replace(/\\([!-/:-@[-`{-~])/g, '$1');

const oneLine = (text: string): string => text.replace(/\s*\r?\n\s*/g, ' ').trim();

const textOf = (value: unknown): string =>
  typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value);

// ── Writing ──────────────────────────────────────────────────────────

function refText(
  field: PostField,
  value: unknown,
  codec: CellCodec,
  text: (t: string) => string
): string {
  const own = codec.writeRef?.(value, field);
  if (own) return own;
  const naddr = encodeNaddr(refAddress(value) ?? '');
  if (naddr) return `nostr:${naddr}`;
  const named = namedRef(value);
  if (!named) return typeof value === 'string' ? text(value) : '';
  const links = named.links.map((link) => link.replaceAll('|', '%7C')).join(' ');
  return links ? `${text(named.name)} (${links})` : text(named.name);
}

function personText(value: unknown, text: (t: string) => string): string {
  if (!isObject(value) || typeof value.pubkey !== 'string') return '';
  const npub = encodeNpub(value.pubkey);
  if (!npub) return '';
  return typeof value.role === 'string' && value.role
    ? `nostr:${npub} (${text(value.role)})`
    : `nostr:${npub}`;
}

/** `2026-12-15T20:00/2026-12-15T21:00 Europe/Prague` */
function dateText(value: unknown): string {
  if (!isObject(value) || typeof value.start !== 'string') return '';
  const end = typeof value.end === 'string' && value.end ? `/${value.end}` : '';
  const zone = typeof value.tzid === 'string' && value.tzid ? ` ${value.tzid}` : '';
  return `${value.start}${end}${zone}`;
}

function itemText(field: PostField, value: unknown, codec: CellCodec, inList: boolean): string {
  if (value === undefined || value === null) return '';
  const escapeText = codec.escape ?? escapePlain;
  const text = (t: string): string => {
    const escaped = escapeText(oneLine(t));
    return inList ? escaped.replaceAll(',', '\\,') : escaped;
  };
  const type = baseType(field.type);
  if (type === 'enum' && typeof value === 'string') return text(fieldOptionLabel(field, value));
  if (type === 'ref') return refText(field, value, codec, text);
  if (type === 'profile') return personText(value, text);
  if (type === 'date') return dateText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return text(codec.serialize?.(value, field) || textOf(value));
}

/** A field's value as a cell of its group's table */
export function cellText(field: PostField, value: unknown, codec: CellCodec = {}): string {
  if (!isListField(field)) return itemText(field, value, codec, false);
  return (Array.isArray(value) ? value : [value])
    .map((item) => itemText(field, item, codec, true))
    .filter(Boolean)
    .join(', ');
}

// ── Reading ──────────────────────────────────────────────────────────

/** `Not Proven (https://a.example https://b.example)`: the name and its links */
const NAMED = /^(.*?)(?:\s*\((https?:\/\/[^\s()]+(?:\s+https?:\/\/[^\s()]+)*)\))?$/;
const DATE = /^(\d{4}-\d{2}-\d{2}(?:T[\d:]+)?)(?:\/(\d{4}-\d{2}-\d{2}(?:T[\d:]+)?))?(?: (\S+))?$/;

function readRef(text: string, codec: CellCodec): unknown {
  const own = codec.readRef?.(text);
  if (own !== undefined) return own;
  const address = decodeNaddr(text.replace(/^nostr:/, ''));
  if (address) return entityFromAddress(address);
  const [, name = '', links = ''] = text.match(NAMED) ?? [];
  return name
    ? entityFromName({ name: unescaped(name), links: links ? links.split(/\s+/) : [] })
    : undefined;
}

function readPerson(text: string): unknown {
  const [, entity = '', role = ''] = text.match(/^(?:nostr:)?(\w+)(?:\s*\((.*)\))?$/) ?? [];
  const pointer = entity ? decodeProfile(entity) : undefined;
  if (!pointer) return undefined;
  return role ? { pubkey: pointer.pubkey, role: unescaped(role) } : { pubkey: pointer.pubkey };
}

function readDate(text: string): unknown {
  const [, start, end, tzid] = text.match(DATE) ?? [];
  return start ? { start, ...(end ? { end } : {}), ...(tzid ? { tzid } : {}) } : undefined;
}

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function readItem(field: PostField, raw: string, codec: CellCodec): unknown {
  const text = unescaped(raw);
  switch (baseType(field.type)) {
    case 'ref':
      return readRef(raw, codec);
    case 'profile':
      return readPerson(raw);
    case 'date':
      return readDate(text);
    case 'number': {
      const number = Number(text);
      return Number.isFinite(number) ? number : undefined;
    }
    case 'boolean':
      return text === 'true';
    case 'enum':
      return matchFieldOption(field, text)?.value ?? text;
    case 'string':
      return codec.deserialize?.(text, field) ?? text;
    default:
      return codec.deserialize?.(text, field) ?? readJson(text);
  }
}

/** A cell's value; undefined for an empty cell or one that doesn't read as the field's type */
export function cellValue(field: PostField, cell: string, codec: CellCodec = {}): unknown {
  const raw = cell.trim();
  if (!raw) return undefined;
  if (!isListField(field)) return readItem(field, raw, codec);
  const items = splitOutsideEscapes(raw, ',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => readItem(field, item, codec))
    .filter((item) => item !== undefined);
  return items.length ? items : undefined;
}

/** Splits at a character that isn't escaped with a backslash */
export function splitOutsideEscapes(text: string, separator: string): string[] {
  const parts: string[] = [''];
  for (let i = 0; i < text.length; i++) {
    const char = text[i] ?? '';
    if (char === separator) parts.push('');
    else if (char === '\\' && i + 1 < text.length) {
      parts[parts.length - 1] += char + (text[i + 1] ?? '');
      i++;
    } else parts[parts.length - 1] += char;
  }
  return parts;
}
