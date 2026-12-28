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
 * Something without a page (e.g. a performer the user didn't create a page for) gets a text
 * line with its name and ids instead, `Performers: Not Proven (https://…, https://…)`; the ids
 * are `i` tags and the links `r` tags too (`things.ts`, ADR-0032). Also that of a field that otherwise only writes an `a`
 * tag, e.g. the reviewed beer.
 */

import { decodeNaddr } from '@stufftr/core/nostr/nip19';
import { WIKI_KIND } from '@stufftr/core/nostr/nip54';
import { splitLineIds, tagsWithoutLineIds } from '@stufftr/core/nostr/nip73';
import type { CellCodec } from './groupCell';
import { groupFields, groupRows, groupValue, isGroupField } from './groupFields';
import { groupTable, readGroupTables } from './groupTable';
import { withoutGroupTags, withTagDetails } from './groupTags';
import { fieldLabel } from './manifest';
import { isStructuredContentKind } from './manifestMappings';
import { entityFromName, refAddress, refIds } from './refValues';
import { idsOfLine, linksPages, thingOf, thingText, valueOfThing } from './things';
import type { PostField } from './types';
import { allowsSeveral, baseType, isListField, listValue } from './valueSchema';

// ── Role fields ──────────────────────────────────────────────────────

/**
 * A field mapped to an `a` tag and to the content of a plain-text kind: a `ref`
 * field (picked entities) or a link-only venue field (its venue page)
 */
export const isPostRoleField = (field: PostField, kind: number): boolean =>
  !isStructuredContentKind(kind) &&
  linksPages(field, kind) &&
  field.mapTo.some((t) => t.kind === kind && t.target === 'content');

/**
 * Whether a field's lines name only what has no page: it is mapped to an `a` tag, not to the text (the
 * reviewed beer), so its pages are plain `a` tags and need no line. Not on wiki pages
 */
const isUnlinkedLineField = (field: PostField, kind: number): boolean => {
  const inText = field.mapTo.some((t) => t.kind === kind && t.target === 'content');
  return kind !== WIKI_KIND && !isGroupField(field) && linksPages(field, kind) && !inText;
};

/** The fields whose lines a plain-text post has */
export const lineFields = (fields: PostField[], kind: number): PostField[] =>
  isStructuredContentKind(kind)
    ? []
    : fields.filter((f) => isPostRoleField(f, kind) || isUnlinkedLineField(f, kind));

/** By field, the values without a page that only the text can name (`isUnlinkedLineField`) */
export function unlinkedValues(
  fields: PostField[],
  kind: number,
  formData: Record<string, unknown>
): Record<string, unknown[]> {
  // An event's fields come once per target (`getFieldsByKind`): together, they say where one goes
  const byId = new Map<string, PostField>();
  for (const f of fields)
    byId.set(f.id, { ...f, mapTo: [...(byId.get(f.id)?.mapTo ?? []), ...f.mapTo] });
  return Object.fromEntries(
    [...byId.values()].flatMap((field) => {
      if (!isUnlinkedLineField(field, kind)) return [];
      const items = listValue(formData[field.id]).filter(
        (v) => typeof v === 'object' && v !== null && !refAddress(v) && thingOf(v, field)
      );
      return items.length > 0 ? [[field.id, items]] : [];
    })
  );
}

/** The lines of a role field's value, one per thing: `<label>: ` and how it is named (`thingText`) */
export function roleLines(field: PostField, value: unknown, codec?: CellCodec): string[] {
  const label = fieldLabel(field);
  return listValue(value).flatMap((v) => {
    const thing = thingOf(v, field, codec);
    const text = thing && thingText(thing);
    return text ? [`${label}: ${text}`] : [];
  });
}

/** What a line names: a page or a name, and the ids and links in its brackets */
export interface LineThing {
  page?: string;
  name?: string;
  ids: string[];
}

const PAGE_LINE = /^(.+?):\s*nostr:(naddr1[02-9ac-hj-np-z]+)$/i;
const NAME_LINE = /^(.+?):\s*(\S.*)$/;

/** A role line's label, its page's address and its other ids; undefined for other lines */
export function roleLineOf(
  line: string
): { label: string; address: string; ids: string[] } | undefined {
  const { text, ids } = splitLineIds(line.trim());
  const [, label = '', naddr = ''] = text.match(PAGE_LINE) ?? [];
  const address = naddr ? decodeNaddr(naddr) : undefined;
  return address ? { label: label.trim(), address, ids } : undefined;
}

/** A name line of one of the fields (only by its label: other text has colons too) */
const nameLine = (line: string, fields: PostField[]) => {
  const { text, ids } = splitLineIds(line);
  const [, label = '', name = ''] = text.match(NAME_LINE) ?? [];
  const field = fields.find((f) => fieldLabel(f) === label.trim());
  return field && name ? { field, thing: { name, ids } } : undefined;
};

/**
 * Splits plain-text content into the text and what the trailing lines name, by field (`lineFields`).
 * A page goes to the role field with the line's label, else (a renamed label) to the next role field
 * in order; a name goes to the field with its label.
 */
export function parsePostRoles(
  content: string,
  fields: PostField[],
  roleFields: PostField[] = fields
): { text: string; things: Map<string, LineThing[]> } {
  const lines = content.split('\n');
  const isPageLine = (line: string) => PAGE_LINE.test(splitLineIds(line).text);
  const isLine = (line: string) => isPageLine(line) || !!nameLine(line, fields);
  let start = lines.length;
  while (start > 0 && isLine(lines[start - 1]?.trim() ?? '')) start--;
  const things = new Map<string, LineThing[]>();
  const add = (id: string, thing: LineThing) => things.set(id, [...(things.get(id) ?? []), thing]);
  let next = 0;
  for (const line of lines.slice(start).map((l) => l.trim())) {
    if (!isPageLine(line)) {
      const named = nameLine(line, fields);
      if (named) add(named.field.id, named.thing);
      continue;
    }
    const page = roleLineOf(line);
    const field = roleFields.find((f) => fieldLabel(f) === page?.label) ?? roleFields[next++];
    if (page && field) add(field.id, { page: page.address, ids: page.ids });
  }
  return { text: lines.slice(0, start).join('\n').trimEnd(), things };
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

/** A linked page, or an entity (`dTag`, empty without a page), by its shape */
const isPageOrEntity = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && (!!refAddress(value) || 'dTag' in value);

/**
 * A referenced thing as JSON content keeps it: a page as its address, an entity without one by its
 * name and ids, and a value that knows more (a venue's place) as it is
 */
function storedThing(value: unknown): unknown[] {
  if (typeof value !== 'object' || value === null) return [value];
  const address = refAddress(value);
  if (address && ('dTag' in value || Object.keys(value).length === 1)) return [address];
  if (address || !('dTag' in value)) return [value];
  const { displayName, externalIds, links } = value as {
    displayName?: string;
    externalIds?: string[];
    links?: string[];
  };
  return displayName
    ? [entityFromName({ name: displayName, ids: externalIds, links: links ?? [] })]
    : [];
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
  const isRef = baseType(field.type) === 'ref' || listValue(value).some(isPageOrEntity);
  const items = isRef ? listValue(value).flatMap(storedThing) : [];
  const stored = items.length > 0 ? items : value;
  if (!isListField(field) && !isRef) return stored;
  if (allowsSeveral(field)) return stored;
  return Array.isArray(stored) ? stored[0] : stored;
}

/** A list field's value from the items read (the first only with `maxItems: 1`), else the first */
const fieldValue = (field: PostField, items: unknown[]): unknown =>
  allowsSeveral(field) ? items : isListField(field) ? items.slice(0, 1) : items[0];

/**
 * The event's other `i` tags on a nameless value, for a field of several entities: ids of
 * picked entities, which editing keeps (`withPageLinks` in
 * plugin-wiki-entity gives picked entities theirs back)
 */
const otherLinks = (tags: string[][]) => {
  const ids = tags.flatMap((t) => (t[0] === 'i' && t[1] ? [t[1]] : []));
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
  const read = readRolesAndGroups(event, fields, codec);
  // A link of something named without a page isn't the event's own
  const links = new Set(linksIn(Object.values(read.values)));
  return { ...read, tags: read.tags.filter(([name, v = '']) => !(name === 'r' && links.has(v))) };
}

/** The links of the entities in fields' values, also in groups' rows */
const linksIn = (value: unknown): string[] => {
  if (typeof value !== 'object' || value === null) return [];
  if (Array.isArray(value)) return value.flatMap(linksIn);
  return 'unlinked' in value
    ? refIds({ links: Reflect.get(value, 'links') })
    : Object.values(value).flatMap(linksIn);
};

function readRolesAndGroups(
  event: { kind: number; content: string; tags: string[][] },
  fields: PostField[],
  codec?: CellCodec
): { text: string; values: Record<string, unknown>; tags: string[][] } {
  const roles = readRoles(event, fields, codec);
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

/** Whether the event links a page in no role: that of a field whose lines name what has none */
const linksPlainPage = (tags: string[][]): boolean =>
  tags.some(
    ([name, value = '', , marker = '']) =>
      name === 'a' && value.startsWith(`${WIKI_KIND}:`) && !marker
  );

function readRoles(
  event: { kind: number; content: string; tags: string[][] },
  fields: PostField[],
  codec?: CellCodec
): { text: string; values: Record<string, unknown>; tags: string[][] } {
  // With its page linked, a field of one thing has no line: one like it is the author's text
  const named = lineFields(fields, event.kind).filter(
    (f) => isPostRoleField(f, event.kind) || allowsSeveral(f) || !linksPlainPage(event.tags)
  );
  if (named.length === 0) return { text: event.content, values: {}, tags: event.tags };
  const { text, things } = parsePostRoles(
    event.content,
    named,
    named.filter((f) => isPostRoleField(f, event.kind))
  );
  const others = tagsWithoutLineIds(event);
  const values: Record<string, unknown> = {};
  for (const field of named) {
    const items = (things.get(field.id) ?? []).map(({ ids, ...thing }) =>
      valueOfThing({ ...thing, ids: idsOfLine(ids, event.tags) }, field, codec)
    );
    if (items.length === 0) continue;
    const keepsLinks = allowsSeveral(field) && isPostRoleField(field, event.kind);
    values[field.id] = keepsLinks ? [...items, ...otherLinks(others)] : fieldValue(field, items);
  }
  const claimed = new Set([...things.values()].flat().map(({ page }) => page));
  const tags = others.filter((t) => !(t[0] === 'a' && claimed.has(t[1] ?? '')));
  return { text, values, tags };
}
