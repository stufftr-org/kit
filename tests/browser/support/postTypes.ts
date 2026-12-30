/**
 * The example post types of the manifest creator, as #755's browser test goes through them: their
 * fields and publish formats as the preview draws them, sample values, and what the published
 * events should hold.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator } from '@playwright/test';
import type { Creator } from './creator';
import type { RelayEvent } from './localRelay';

const EXAMPLES_FILE = join(import.meta.dirname, '../../../tools/manifest-creator/lib/examples.ts');

/**
 * The keys of the creator's `EXAMPLES` (the example picker's option values), read from its source:
 * Playwright loads that app's modules as CommonJS, where its packages don't resolve. The test
 * checks this list against the picker, so an example it misses fails instead of going untested.
 */
export const EXAMPLE_KEYS: string[] = (() => {
  const source = readFileSync(EXAMPLES_FILE, 'utf8');
  const body = source.split('export const EXAMPLES')[1]?.split('\n};')[0] ?? '';
  return [...body.matchAll(/^ {2}'?([a-z0-9-]+)'?: /gm)].flatMap((match) =>
    match[1] ? [match[1]] : []
  );
})();

interface Mapping {
  kind: number;
  target: string;
  tagName?: string;
  path?: string;
}

/** A field of the post type as drawn: its element id, component, value type and mappings */
export interface Field {
  id: string;
  component: string;
  type?: string;
  required: boolean;
  options: string[];
  maximum?: number;
  mapTo: Mapping[];
}

export interface Format {
  id: string;
  label: string;
  kinds: number[];
  default: boolean;
  userSelectable: boolean;
}

/** A tag every event of a kind has, whatever the values (`fixedTags`) */
export interface FixedTag {
  kind: number;
  tag: string[];
}

/** What the preview's post draws: the merged type's fields and formats, and its own kinds */
export interface DrawnType {
  fields: Field[];
  formats: Format[];
  fixedTags: FixedTag[];
  /** Kinds the type's own fields write (not its parent's) */
  ownKinds: number[];
}

/** The preview's post type, once it is drawn (runs in the page) */
export async function drawnType(post: Locator): Promise<DrawnType> {
  return post.evaluate((el) => {
    type Props = Record<string, unknown> & { mapTo?: Mapping[] };
    type Elements = Record<string, { type: string; props?: Props; visible?: unknown }>;
    const host = el as HTMLElement & { manifest?: { body?: { spec?: { elements?: Elements } }[] } };
    const render = el.shadowRoot?.querySelector('str-render') as
      | (HTMLElement & { spec?: { elements?: Elements } })
      | null;
    const inner = render?.shadowRoot?.querySelector('str-post') as
      | (HTMLElement & { publishFormats?: Format[]; fixedTags?: FixedTag[] })
      | null;
    const fields = Object.entries(render?.spec?.elements ?? {}).flatMap(([id, element]) => {
      const props = element.props ?? {};
      if (!Array.isArray(props.mapTo)) return [];
      // Only for reading older posts: not in the form
      const visible = element.visible as { $state?: string; eq?: unknown } | undefined;
      if (visible?.$state === '/host/mode' && visible.eq === 'view') return [];
      const schema = (props.schema ?? {}) as { maximum?: number };
      const options = Array.isArray(props.options)
        ? (props.options as { value: string }[]).map((option) => option.value)
        : [];
      return [
        {
          id,
          component: element.type,
          type: typeof props.type === 'string' ? props.type : undefined,
          required: props.required === true,
          options,
          maximum: schema.maximum,
          mapTo: props.mapTo,
        },
      ];
    });
    const own = Object.values(host.manifest?.body?.[0]?.spec?.elements ?? {}).flatMap((element) =>
      Array.isArray(element.props?.mapTo) ? element.props.mapTo.map((m) => m.kind) : []
    );
    return {
      fields,
      formats: (inner?.publishFormats ?? []).map((format) => ({
        id: format.id,
        label: format.label,
        kinds: format.kinds ?? [],
        default: format.default === true,
        userSelectable: format.userSelectable !== false,
      })),
      fixedTags: inner?.fixedTags ?? [],
      ownKinds: [...new Set(own)].sort((a, b) => a - b),
    };
  });
}

/** Whether the preview's post has drawn its type's post (inside its <str-render>) */
const typeDrawn = (post: Locator): Promise<boolean> =>
  post.evaluate(
    (el) => !!el.shadowRoot?.querySelector('str-render')?.shadowRoot?.querySelector('str-post')
  );

/** A geohash in Bratislava, for location fields */
const GEOHASH = 'u2edk8';

/** A pubkey for entities the sample values link to (not one of the test's accounts) */
const ENTITY_PUBKEY = 'e'.repeat(64);

/** A sample text for a field: its id in words (a wiki table escapes `_`) */
const sampleText = (field: Field): string => `Sample ${field.id.replace(/[^a-zA-Z0-9]+/g, ' ')}`;

/**
 * Values that need a search, an upload or other events, given only to required fields, as the
 * smallest value their check takes (the test reports a required field without one)
 */
const REQUIRED_SAMPLES: Record<string, (format?: Format) => unknown> = {
  StrList: () => ['new:Sample list'],
  StrMedia: () => ['https://example.com/sample.jpg'],
  // A venue of its own per format: a linked venue page published before keeps its slug
  StrVenue: (format) => [
    {
      geohash: GEOHASH,
      lat: 48.1486,
      lon: 17.1077,
      name: `Sample venue ${format?.id ?? ''}`.trim(),
    },
  ],
  StrEntity: () => [
    { dTag: 'sample-entity', resolvedPubkey: ENTITY_PUBKEY, displayName: 'Sample entity' },
  ],
};

/** A sample value for a field by its value type, or undefined where the test has none */
function sampleValue(field: Field, format?: Format): unknown {
  switch (field.type) {
    case 'string':
      return sampleText(field);
    case 'number':
      return Math.min(field.maximum ?? 4, 4);
    case 'boolean':
      return true;
    case 'enum':
      return field.options[0];
    case 'geo':
      return GEOHASH;
    case 'date':
      return format?.id === 'timed'
        ? { start: '2026-12-31T19:30', tzid: 'Europe/Bratislava' }
        : { start: '2026-12-31' };
    default:
      if (field.component === 'StrHashtag') return ['sample'];
      return field.required ? REQUIRED_SAMPLES[field.component]?.(format) : undefined;
  }
}

/** Sample values of every field that has one */
export const sampleValues = (fields: Field[], format?: Format): Record<string, unknown> =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const value = sampleValue(field, format);
      return value === undefined ? [] : [[field.id, value]];
    })
  );

/**
 * The kinds a post of this type is published as: its format's, or without formats the kinds its
 * own fields write. A parent's field doesn't add a kind (#747; where to fix that is open there).
 */
export function expectedKinds(type: DrawnType, format?: Format): number[] {
  if (format) return [...format.kinds].sort((a, b) => a - b);
  if (type.ownKinds.length > 0) return type.ownKinds;
  // A type that only extends (its own elements write nothing): its parent's kinds
  return [...new Set(type.fields.flatMap((field) => field.mapTo.map((m) => m.kind)))].sort(
    (a, b) => a - b
  );
}

/** Tags any published post may carry besides its fields': its type's label, links, `alt` */
const FRAME_TAGS = ['d', 'alt', 'L', 'l', 'client', 'e', 'a', 'k'];
/** Tags a kind's NIP adds: a wiki page's title (NIP-54), a calendar event's days (NIP-52) */
const KIND_TAGS: Record<number, string[]> = {
  30818: ['title'],
  31922: ['D'],
  31923: ['D', 'start_tzid', 'end_tzid'],
};
/** Tags a field's plugin adds beside its mapping: a venue's name and ids */
const COMPONENT_TAGS: Record<string, string[]> = { StrVenue: ['location', 'i'], StrEntity: ['i'] };
/** Events a field publishes beside the post: a list field's list (NIP-51) */
const COMPONENT_EVENTS: Record<string, number[]> = { StrList: [30003] };

/** The value at a dotted path of a JSON content (`ratings.overall`) */
const atPath = (content: string, path: string): unknown => {
  try {
    return path
      .split('.')
      .reduce<unknown>(
        (value, key) =>
          value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined,
        JSON.parse(content)
      );
  } catch {
    return undefined;
  }
};

/** The words of a value as they show or are written: a list's items, a date's day */
const shown = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(String);
  if (value && typeof value === 'object') return [];
  return [String(value)];
};

const isEmpty = (value: unknown): boolean =>
  value === undefined || (Array.isArray(value) && value.length === 0);

/** What is wrong with where one mapping of a field put its value in the event, if anything */
function mappingProblem(
  event: RelayEvent,
  field: Field,
  mapping: Mapping,
  value: unknown
): string | undefined {
  const where = `${field.id} → ${mapping.target}${mapping.tagName ? ` ${mapping.tagName}` : ''}`;
  if (mapping.target === 'tag' && mapping.tagName) {
    const written = event.tags.filter((tag) => tag[0] === mapping.tagName).map((t) => t[1]);
    if (written.length === 0) return `${where}: no tag`;
    if (typeof value === 'string' && !written.some((w) => w?.includes(value)))
      return `${where}: ${JSON.stringify(written)} lacks ${JSON.stringify(value)}`;
    return undefined;
  }
  if (mapping.target === 'content' && mapping.path)
    return atPath(event.content, mapping.path) === undefined ? `${where}: missing` : undefined;
  const missing = shown(value).filter((word) => !event.content.includes(word));
  return missing.length > 0 ? `${where}: content lacks ${JSON.stringify(missing)}` : undefined;
}

/** The tags an event may carry: the frame's, its kind's, and those of the fields with a value */
function explainedTags(
  event: RelayEvent,
  fields: Field[],
  values: Record<string, unknown>
): Set<string> {
  const explained = new Set([...FRAME_TAGS, ...(KIND_TAGS[event.kind] ?? [])]);
  for (const field of fields) {
    const mappings = field.mapTo.filter((m) => m.kind === event.kind);
    for (const m of mappings) if (m.target === 'tag' && m.tagName) explained.add(m.tagName);
    if (mappings.length > 0 && values[field.id] !== undefined)
      for (const name of COMPONENT_TAGS[field.component] ?? []) explained.add(name);
  }
  return explained;
}

/**
 * What is wrong with an event of the post: a field's value missing where its mapping puts it, a
 * fixed tag of its kind missing, or a tag no field, fixed or frame tag explains. Empty when the event is as expected.
 */
export function eventProblems(
  event: RelayEvent,
  { fields, fixedTags }: DrawnType,
  values: Record<string, unknown>
): string[] {
  const problems = fields.flatMap((field) =>
    isEmpty(values[field.id])
      ? []
      : field.mapTo
          .filter((m) => m.kind === event.kind)
          .flatMap((m) => mappingProblem(event, field, m, values[field.id]) ?? [])
  );
  const explained = explainedTags(event, fields, values);
  for (const { kind, tag } of fixedTags) {
    if (kind !== event.kind) continue;
    explained.add(tag[0] ?? '');
    if (!event.tags.some((t) => t.join('\n') === tag.join('\n')))
      problems.push(`no fixed tag ${tag.join(' ')}`);
  }
  const unexplained = [...new Set(event.tags.map((tag) => tag[0] ?? ''))].filter(
    (name) => !explained.has(name)
  );
  if (unexplained.length > 0) problems.push(`tags no field writes: ${unexplained.join(', ')}`);
  return problems;
}

/** An addressable event's address (`kind:pubkey:d`) */
const addressOf = (event: RelayEvent): string | undefined => {
  const d = event.tags.find((tag) => tag[0] === 'd')?.[1];
  return d === undefined ? undefined : `${event.kind}:${event.pubkey}:${d}`;
};

/**
 * The events one publish wrote, split into the post's, the ones published with it (a venue's wiki
 * page that an event names by its `a` tag, a list field's list) and any other
 */
export function splitPublished(
  events: RelayEvent[],
  kinds: number[],
  fields: Field[] = [],
  values: Record<string, unknown> = {}
): { post: RelayEvent[]; linked: RelayEvent[]; other: RelayEvent[] } {
  const post = events.filter((event) => kinds.includes(event.kind));
  const effects = new Set(
    fields
      .filter((field) => values[field.id] !== undefined)
      .flatMap((field) => COMPONENT_EVENTS[field.component] ?? [])
  );
  const linked = events.filter((event) => !kinds.includes(event.kind) && effects.has(event.kind));
  // Pages an event of the post, or one published with it, names
  for (let added = true; added; ) {
    const named = new Set(
      [...post, ...linked].flatMap((e) =>
        e.tags.flatMap((t) => (t[0] === 'a' && t[1] ? [t[1]] : []))
      )
    );
    const more = events.filter((e) => {
      const address = addressOf(e);
      return !kinds.includes(e.kind) && !linked.includes(e) && !!address && named.has(address);
    });
    linked.push(...more);
    added = more.length > 0;
  }
  const other = events.filter((event) => !post.includes(event) && !linked.includes(event));
  return { post, linked, other };
}

/** The events on the relay, each once (every relay URL keeps its own copy) */
export const uniqueEvents = (events: RelayEvent[]): RelayEvent[] => [
  ...new Map(events.map((event) => [event.id, event])).values(),
];

/** Opens an example by its key in the creator's example picker; its post type, once drawn */
export async function openExampleKey(creator: Creator, key: string): Promise<Locator> {
  await creator.page.getByRole('combobox', { name: 'Example' }).selectOption(key);
  const post = creator.preview.locator('str-post').first();
  await expect.poll(() => typeDrawn(post), { timeout: 15_000 }).toBe(true);
  return post;
}
