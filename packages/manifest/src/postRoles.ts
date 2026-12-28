/**
 * @stufftr/manifest - References with a role in posts
 *
 * A post can reference entities in roles, e.g. a beer review's beer, where it
 * was tasted and where it was bought. Every referenced entity is a plain `a`
 * tag. In plain-text kinds (kind 1) tags can't say which `a` tag is which, so
 * a role field (a `ref` field mapped to an `a` tag and to the content) adds a
 * NIP-27 mention line to the text: `Tasted at: nostr:naddr1…`. Other clients
 * show it as a link; reading matches the line's label to the field.
 *
 * An entity without a page (e.g. a performer the user didn't create a page for) gets a text
 * line with its name and web links instead, `Performers: Not Proven (https://…, https://…)`.
 * Its links are `i` tags too.
 */

import { decodeNaddr, encodeNaddr } from '@stufftr/core/nostr/nip19';
import { tagsWithoutLineIds } from '@stufftr/core/nostr/nip73';
import type { CellCodec } from './groupCell';
import { groupFields, groupRows, groupValue, isGroupField } from './groupFields';
import { groupTable, readGroupTables } from './groupTable';
import { withoutGroupTags, withTagDetails } from './groupTags';
import { fieldLabel } from './manifest';
import { isStructuredContentKind } from './manifestMappings';
import {
  entityFromAddress,
  entityFromName,
  isPageOnly,
  type NamedRef,
  namedRef,
  refAddress,
  refAddresses,
} from './refValues';
import type { PostField } from './types';
import { allowsSeveral, baseType, isListField, listValue } from './valueSchema';

// ── Role fields ──────────────────────────────────────────────────────

const targetsOf = (field: PostField) => field.mapTo;

/**
 * A field mapped to an `a` tag and to the content of a plain-text kind: a `ref`
 * field (picked entities) or a link-only venue field (its venue page)
 */
export const isPostRoleField = (field: PostField, kind: number): boolean =>
  !isStructuredContentKind(kind) &&
  targetsOf(field).some((t) => t.kind === kind && t.target === 'tag' && t.tagName === 'a') &&
  targetsOf(field).some((t) => t.kind === kind && t.target === 'content');

const inBrackets = (links: string[] = []): string => (links.length ? ` (${links.join(', ')})` : '');

/**
 * The lines of a role field's value: `<label>: nostr:naddr1…` per entity with a page (a venue's also
 * with its map links, so its `i` tags are known by them, ADR-0032), and
 * `<label>: <name> (<links>)` per entity without one, also when the post's text names it (a
 * guess whether it does could drop a name)
 */
export function roleLines(field: PostField, value: unknown, codec?: CellCodec): string[] {
  const label = fieldLabel(field);
  return (Array.isArray(value) ? value : [value]).flatMap((v) => {
    const address = refAddress(v);
    if (address) {
      const naddr = encodeNaddr(address);
      const links = codec?.nameOf?.(v, field)?.links;
      return naddr ? [`${label}: nostr:${naddr}${inBrackets(links)}`] : [];
    }
    const named = namedRef(v) ?? codec?.nameOf?.(v, field);
    return named?.name ? [`${label}: ${named.name}${inBrackets(named.links)}`] : [];
  });
}

/** Links in brackets, if any, at the end of a line */
const LINKS = String.raw`(?:\s*\((https?:\/\/[^\s(),]+(?:,\s*https?:\/\/[^\s(),]+)*)\))?\s*$`;
const linksOf = (list = ''): string[] => (list ? list.split(/,\s*/) : []);

const ROLE_LINE = new RegExp(String.raw`^(.+?):\s*nostr:(naddr1[02-9ac-hj-np-z]+)${LINKS}`, 'i');

/** The page a role line links: its address (`kind:pubkey:d-tag`) and the other links of it */
export interface LinkedPage {
  address: string;
  links: string[];
}

/** A role line's label and its page; undefined for other lines */
export const roleLineOf = (line: string): ({ label: string } & LinkedPage) | undefined => {
  const [, label = '', naddr = '', links] = line.trim().match(ROLE_LINE) ?? [];
  const address = naddr ? decodeNaddr(naddr) : undefined;
  return address ? { label: label.trim(), address, links: linksOf(links) } : undefined;
};

/** `<label>: <name>` with its links in brackets, if any */
const NAME_LINE = new RegExp(String.raw`^(.+?):\s*(\S.*?)${LINKS}`);

/** A name line of one of the role fields (only by its label: other text has colons too) */
const nameLine = (line: string, roleFields: PostField[]) => {
  const [, label = '', name = '', links] = line.match(NAME_LINE) ?? [];
  const field = roleFields.find((f) => fieldLabel(f) === label.trim());
  if (!field || !name) return undefined;
  return { field, named: { name, links: linksOf(links) } };
};

/**
 * Splits plain-text content into the text and the trailing role lines. Each
 * line's address goes to the role field with that label, else (a renamed
 * label) to the next role field in order. A name line (an entity without a page)
 * goes to the role field with its label.
 */
export function parsePostRoles(
  content: string,
  roleFields: PostField[]
): { text: string; roles: Map<string, LinkedPage[]>; named: Map<string, NamedRef[]> } {
  const lines = content.split('\n');
  const isRoleLine = (line: string) => ROLE_LINE.test(line) || !!nameLine(line, roleFields);
  let start = lines.length;
  while (start > 0 && isRoleLine(lines[start - 1]?.trim() ?? '')) start--;
  const roles = new Map<string, LinkedPage[]>();
  const named = new Map<string, NamedRef[]>();
  const add = <T>(map: Map<string, T[]>, id: string, item: T) =>
    map.set(id, [...(map.get(id) ?? []), item]);
  let next = 0;
  for (const line of lines.slice(start).map((l) => l.trim())) {
    if (!ROLE_LINE.test(line)) {
      const byName = nameLine(line, roleFields);
      if (byName) add(named, byName.field.id, byName.named);
      continue;
    }
    const page = roleLineOf(line);
    const field = roleFields.find((f) => fieldLabel(f) === page?.label) ?? roleFields[next++];
    if (page && field) add(roles, field.id, { address: page.address, links: page.links });
  }
  return { text: lines.slice(0, start).join('\n').trimEnd(), roles, named };
}

/**
 * Plain-text content (kind 1): the text fields, then the groups' tables (`groupTable`), then the
 * role fields' mention lines
 */
export function plainTextContent(
  allFields: PostField[],
  formData: Record<string, unknown>,
  codec?: CellCodec
): string {
  const fields = allFields.filter((field) => !isGroupField(field));
  const tables = allFields
    .filter(isGroupField)
    .map((field) => groupTable(field, formData[field.id], codec))
    .filter(Boolean);
  // References and venues hold objects (or lists of them), written as mention lines;
  // every other value is text, a list of values (e.g. tags) joined
  const isObject = (v: unknown): boolean => typeof v === 'object' && v !== null;
  const isEmptyList = (v: unknown): boolean => Array.isArray(v) && v.length === 0;
  const isRole = (field: PostField) => {
    const value = formData[field.id];
    return (
      baseType(field.type) === 'ref' ||
      (Array.isArray(value) ? value.some(isObject) : isObject(value))
    );
  };
  const text = fields
    .filter((field) => !isRole(field))
    .map((field) => formData[field.id])
    .filter((value) => value !== undefined && value !== null && !isEmptyList(value))
    .map((value) => (Array.isArray(value) ? value.join(', ') : value));
  const lines = fields
    .filter(isRole)
    .flatMap((field) => roleLines(field, formData[field.id], codec));
  if (tables.length === 0) return [...text, ...lines].join('\n');
  return [text.join('\n'), ...tables, lines.join('\n')].filter(Boolean).join('\n\n');
}

/**
 * A value in structured (JSON) content: a referenced entity is stored as its address. A list is
 * stored as a list, except with `maxItems: 1`, as its one value (the shape of format 1); readers
 * accept both (`listValue`).
 */
export function structuredContentValue(field: PostField, value: unknown): unknown {
  if (isGroupField(field)) {
    const fields = groupFields(field);
    const rows = groupRows(value).map((row) =>
      Object.fromEntries(
        fields.flatMap((sub) =>
          row[sub.id] === undefined ? [] : [[sub.id, structuredContentValue(sub, row[sub.id])]]
        )
      )
    );
    return groupValue(field, rows);
  }
  const isRole = field.input?.linkOnly === true;
  const isRef = baseType(field.type) === 'ref' || isRole;
  // A venue in a role is kept with its ids, only a page read back as its address
  const items = isRole
    ? listValue(value).map((v) => (isPageOnly(v) ? (refAddress(v) ?? v) : v))
    : isRef
      ? refAddresses(value)
      : [];
  const stored = items.length > 0 ? items : value;
  if (!isListField(field) && !isRef) return stored;
  if (allowsSeveral(field)) return stored;
  return Array.isArray(stored) ? stored[0] : stored;
}

/** A list field's value from the items read (the first only with `maxItems: 1`), else the first */
const fieldValue = (field: PostField, items: unknown[]): unknown =>
  allowsSeveral(field) ? items : isListField(field) ? items.slice(0, 1) : items[0];

/**
 * The event's other `i` tags on a nameless value, for a field of several entities: links of
 * picked entities and of entities the text names, which editing keeps (`withPageLinks` in
 * plugin-wiki-entity gives picked entities theirs back)
 */
const otherLinks = (tags: string[][], named: NamedRef[]) => {
  const claimed = new Set(named.flatMap((n) => n.links));
  const ids = tags.flatMap((t) => (t[0] === 'i' && t[1] && !claimed.has(t[1]) ? [t[1]] : []));
  return ids.length ? [{ dTag: '', resolvedPubkey: '', externalIds: ids, unlinked: true }] : [];
};

/**
 * Reads the structure of a plain-text post: the text without role lines and groups' tables, each
 * role field's entities (with and without a page) and each group's rows, and the tags without
 * the ones those claim (for the other fields, e.g. the reviewed beer). `codec`: the plugins'
 * reading of their texts (`pluginCells` of `@stufftr/plugins/cells`).
 */
export function readPostRoles(
  event: { kind: number; content: string; tags: string[][] },
  fields: PostField[],
  codec?: CellCodec
): { text: string; values: Record<string, unknown>; tags: string[][] } {
  const roles = readRoles(event, fields);
  const groups = fields.filter(
    (f) => isGroupField(f) && f.mapTo.some((t) => t.kind === event.kind && t.target === 'table')
  );
  if (groups.length === 0) return roles;
  const { text, values } = readGroupTables(roles.text, groups, codec);
  const found = groups.filter((f) => f.id in values);
  return {
    text,
    values: { ...roles.values, ...withTagDetails(found, values, event) },
    tags: withoutGroupTags(roles.tags, found, values, event.kind),
  };
}

function readRoles(
  event: { kind: number; content: string; tags: string[][] },
  fields: PostField[]
): { text: string; values: Record<string, unknown>; tags: string[][] } {
  const roleFields = fields.filter((f) => isPostRoleField(f, event.kind));
  if (roleFields.length === 0) return { text: event.content, values: {}, tags: event.tags };
  const { text, roles, named } = parsePostRoles(event.content, roleFields);
  const unnamed = tagsWithoutLineIds(event);
  const values: Record<string, unknown> = {};
  for (const field of roleFields) {
    const names = named.get(field.id) ?? [];
    const entities = [
      ...(roles.get(field.id) ?? []).map(({ address, links }) => ({
        ...entityFromAddress(address),
        externalIds: links,
      })),
      ...names.map(entityFromName),
    ];
    if (entities.length === 0) continue;
    values[field.id] = allowsSeveral(field)
      ? [...entities, ...otherLinks(unnamed, names)]
      : fieldValue(field, entities);
  }
  const claimed = new Set([...roles.values()].flat().map(({ address }) => address));
  const tags = unnamed.filter((t) => !(t[0] === 'a' && claimed.has(t[1] ?? '')));
  return { text, values, tags };
}
