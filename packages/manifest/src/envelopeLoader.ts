/**
 * @stufftr/manifest/envelopeLoader - Loading a manifest (#694): envelope → `extends` merged →
 * `fields` spread into their elements → the body to render picked → the post's field list and
 * its checks. Issues are reported with the loader's severities (ADR-0019), never thrown.
 *
 * The renderer checks the picked body's spec against its catalog after this
 * (`@stufftr/render`: the types' stubs loaded first; `checkManifest` then checks with `specIssues`); this module has no
 * json-render or Zod.
 *
 * A body whose root is a `StrPost` is a post type: `post` is the post as headless code reads it,
 * the one field list (`fields`) with the envelope's rules and the post element's props
 * (`publishFormats`, `actions`, `linkManifest`, `lists`, `listType`, `wikiConfig`,
 * `constants`, `alt`); `output` narrows what publishing produces. Its fields are checked as every post's are: value schemas (`$ref`s,
 * `pattern`s), plugin types and inputs, rules, kinds, declared actions.
 */

import { escapePointer, nestedDeeperThan } from '@stufftr/core/helpers/json';
import { barePlaceholders } from '@stufftr/core/helpers/placeholders';
import { addressParts } from '@stufftr/core/nostr/address';
import { isPublicRelayUrl } from '@stufftr/core/nostr/relays';
import type { ActionOutput } from './actionTypes';
import {
  type BodyEntry,
  ENVELOPE_JSON_SCHEMA,
  type Envelope,
  type EnvelopeRule,
  isEnvelope,
  MAX_EXTENDS_DEPTH,
  MAX_EXTENDS_PARENTS,
  MAX_JSON_NESTING,
  MAX_SPEC_DEPTH,
  MAX_SPEC_ELEMENTS,
  MAX_SPEC_TEXT,
  PARTIAL_ENVELOPE_JSON_SCHEMA,
  pickBody,
  type ReadableFormat,
  type Spec,
} from './envelope';
import {
  checkRuleNames,
  fieldList,
  POST_TYPE,
  placedIds,
  postRules,
  spreadFields,
} from './envelopeFields';
import { mergeEnvelopes } from './envelopeMerge';
import { type Persist, persistIssues, validPersist } from './envelopePersist';
import { type LoadOptions, loadManifest, type ManifestIssue } from './loader';
import { composeLinkedRefIssues, isBareRef } from './manifestRefs';
import { validateValue } from './schemaValidation';
import { standardsIssues } from './standardsCheck';
import type { NostrPostManifest, PostField } from './types';

export interface EnvelopeOptions extends LoadOptions {
  /** The formats the app renders, most preferred first; default: the first body */
  formats?: readonly ReadableFormat[];
  /** The envelopes `extends` names, resolved and merged over their own parents, in its order */
  parents?: readonly Envelope[];
  /**
   * Rewrites the bodies before they're checked and the post is read: the merged envelope, its
   * `fields` spread into the elements, in; the envelope to load and what it says, out (the
   * renderer's migrations of old props to its components' versions, `@stufftr/render`'s
   * `componentVersions`; ADR-0024)
   */
  migrate?: (envelope: Envelope) => { envelope: Envelope; issues: ManifestIssue[] };
}

export interface LoadedEnvelope {
  /** The envelope merged with its parents, as written: what a child's `extends` merges onto */
  merged?: Envelope;
  /** The merged envelope with `fields` spread into the bodies; undefined after a fatal issue */
  envelope?: Envelope;
  /** The body to render, and its index in `envelope.body` */
  body?: { entry: BodyEntry; index: number };
  /** The post type of the body (its root is a `StrPost`), as headless code reads it */
  post?: NostrPostManifest;
  /** What publishing the post may produce, narrowed by the post element's `output` (#598) */
  output?: ActionOutput;
  /** The post's fields (`post.fields`); empty for a dashboard */
  fields: readonly PostField[];
  /** Where the reader's state is kept (`persist`, its entries without issues), merged */
  persist?: Persist;
  issues: ManifestIssue[];
}

/** Keys of the post element's props headless code reads, as a post's */
const POST_PROPS = [
  'publishFormats',
  'actions',
  'linkManifest',
  'lists',
  'listType',
  'wikiConfig',
  'constants',
  'alt',
  'titleTemplate',
  'dTagTemplate',
  'fixedTags',
  'preview',
] as const;

const fatal = (code: string, path = '', detail?: string): LoadedEnvelope => ({
  fields: [],
  issues: [{ severity: 'fatal', code, path, ...(detail ? { detail } : {}) }],
});

function shapeIssues(raw: unknown, partial: boolean): ManifestIssue[] {
  const checked = validateValue(raw, partial ? PARTIAL_ENVELOPE_JSON_SCHEMA : ENVELOPE_JSON_SCHEMA);
  if (checked.success) return [];
  return checked.error.map((issue) => ({
    severity: 'fatal',
    code: 'schema',
    path: issue.location,
    keyword: issue.keyword,
    ...(issue.limit === undefined ? {} : { limit: issue.limit }),
  }));
}

/**
 * The limits: elements per spec, depth below the root. An element at depth `MAX_SPEC_DEPTH` is
 * too deep, as the renderer doesn't draw it either. An element placed in several parents is
 * checked along its deepest path
 */
function limitIssues(spec: Spec, at: string): ManifestIssue[] {
  if (Object.keys(spec.elements).length > MAX_SPEC_ELEMENTS) {
    return [
      { severity: 'fatal', code: 'too-large', path: `${at}/elements`, limit: MAX_SPEC_ELEMENTS },
    ];
  }
  let deepest = 0;
  // The deepest depth each element was reached at; a cycle stops past the limit
  const reached = new Map<string, number>();
  const walk = (id: string, depth: number) => {
    const element = spec.elements[id];
    if (!element || (reached.get(id) ?? -1) >= depth || depth > MAX_SPEC_DEPTH) return;
    reached.set(id, depth);
    deepest = Math.max(deepest, depth);
    for (const child of placedIds(element)) walk(child, depth + 1);
  };
  walk(spec.root, 0);
  return deepest >= MAX_SPEC_DEPTH
    ? [{ severity: 'fatal', code: 'too-deep', path: `${at}/root`, limit: MAX_SPEC_DEPTH }]
    : [];
}

/**
 * Relays an element names (`relays`) that won't be asked: only public `wss://` ones are
 * (`publicRelayUrls`, render's `elementProperties`), a manifest being from anyone (#705)
 */
function relayIssues(spec: Spec, at: string): ManifestIssue[] {
  return Object.entries(spec.elements).flatMap(([id, element]) => {
    const relays = (element.props as Record<string, unknown> | undefined)?.relays;
    if (!Array.isArray(relays)) return [];
    return relays.flatMap((url, i) =>
      typeof url === 'string' && isPublicRelayUrl(url)
        ? []
        : [
            {
              severity: 'presentation' as const,
              code: 'relay-not-used',
              path: `${at}/${escapePointer(id)}/props/relays/${i}`,
              detail: String(url),
            },
          ]
    );
  });
}

/** A format 2 pointer (`/fields/1/input/value/schema/maxLength`) as one into the body */
function bodyPath(path: string, places: ReadonlyMap<string, string>, post: string): string {
  const key = path.split('/')[1] as (typeof POST_PROPS)[number];
  if (POST_PROPS.includes(key)) return `${post}/props${path}`;
  const field = /^(\/fields\/\d+(?:\/input\/fields\/\d+)*)(.*)$/.exec(path);
  const element = field ? places.get(field[1] ?? '') : undefined;
  if (!field || !element) return path;
  const rest = field[2] ?? '';
  if (rest === '/uiPlugin') return `${element}/type`;
  const prop = rest.replace(/^\/input\/value\/schema/, '/schema').replace(/^\/input\//, '/');
  return `${element}/props${prop}`;
}

/** Each field's format 2 pointer → its element's pointer */
function fieldPlaces(
  fields: readonly Pick<PostField, 'id' | 'input'>[],
  base: string,
  at = '/fields'
): Map<string, string> {
  const places = new Map<string, string>();
  fields.forEach((field, i) => {
    places.set(`${at}/${i}`, `${base}/${field.id}`);
    for (const [key, value] of fieldPlaces(
      field.input?.fields ?? [],
      base,
      `${at}/${i}/input/fields`
    )) {
      places.set(key, value);
    }
  });
  return places;
}

/** Rule names the post and its fields' `checks` name that the envelope doesn't have */
function ruleNameIssues(envelope: Envelope, spec: Spec, base: string): ManifestIssue[] {
  const known = new Set((envelope.rules ?? []).map((rule) => rule.id));
  return Object.entries(spec.elements).flatMap(([id, element]) => {
    const props = element.props ?? {};
    const named = [
      ...checkRuleNames(props).map((name) => ({ name, key: 'checks' })),
      ...(element.type === POST_TYPE && Array.isArray(props.rules)
        ? props.rules
            .filter((r): r is string => typeof r === 'string')
            .map((name) => ({ name, key: 'rules' }))
        : []),
    ];
    return named
      .filter(({ name }) => !known.has(name))
      .map(({ name, key }) => ({
        severity: 'event' as const,
        code: 'rule-unknown',
        path: `${base}/${id}/props/${key}`,
        detail: name,
      }));
  });
}

/**
 * Templates in the post's props are written in json-render's syntax (`"${name} (Beer)"`, #690);
 * the coordinator and the wiki read `@stufftr/manifest/template`'s (`{name}`)
 */
export function specTemplates(value: unknown): unknown {
  if (typeof value === 'string') return barePlaceholders(value);
  if (Array.isArray(value)) return value.map(specTemplates);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [key, specTemplates(inner)])
  );
}

/** The post as headless code reads it, from the body's root `StrPost` */
function postOf(envelope: Envelope, spec: Spec, fields: PostField[]): NostrPostManifest {
  const props = spec.elements[spec.root]?.props ?? {};
  const own = Object.fromEntries(
    POST_PROPS.filter((key) => props[key] !== undefined).map((key) => [
      key,
      specTemplates(props[key]),
    ])
  );
  // The post's `rules` name the envelope's, or are written there whole
  const inline = (Array.isArray(props.rules) ? props.rules : []).filter(
    (rule): rule is EnvelopeRule => typeof rule === 'object' && rule !== null
  );
  const all =
    inline.length > 0 ? { ...envelope, rules: [...(envelope.rules ?? []), ...inline] } : envelope;
  const rules = postRules(all);
  return {
    id: envelope.id,
    version: envelope.version,
    ...(envelope.metadata ? { metadata: envelope.metadata } : {}),
    ...own,
    fields,
    ...(rules.length > 0 ? { rules } : {}),
  } as NostrPostManifest;
}

/**
 * The post checked as every post is, with pointers into the body; its fields with their `type`
 * filled in from their schema
 */
function checkedPost(
  post: NostrPostManifest,
  base: string,
  root: string,
  options: LoadOptions
): { post: NostrPostManifest; issues: ManifestIssue[] } {
  // As JSON: what's published is checked, not what code left undefined
  const json = JSON.parse(JSON.stringify(post)) as object;
  const places = fieldPlaces(post.fields, base);
  const loaded = loadManifest(json, options);
  const checked = loaded.manifest ?? post;
  const issues = loaded.issues.map((issue) => ({
    ...issue,
    path: bodyPath(issue.path, places, `${base}/${root}`),
  }));
  return { post: checked, issues };
}

/** The written envelope merged over its parents, checked whole; issues of the merge */
function mergedEnvelope(
  written: Envelope,
  options: EnvelopeOptions
): { envelope?: Envelope; issues: ManifestIssue[] } {
  if (written.extends === undefined) return { envelope: written, issues: [] };
  const parents = options.parents ?? [];
  const merged = mergeEnvelopes(parents, written);
  const issues: ManifestIssue[] = merged.issues.map((issue) => ({
    severity: 'event' as const,
    ...issue,
  }));
  if (parents.length === 0)
    issues.push({ severity: 'event', code: 'parent-missing', path: '/extends' });
  const whole = shapeIssues(merged.envelope, false);
  return whole.length > 0
    ? { issues: [...issues, ...whole] }
    : { envelope: merged.envelope, issues };
}

/** The post of a body whose root is a `StrPost`: its fields, checked */
function postResult(
  envelope: Envelope,
  spec: Spec,
  base: string,
  options: LoadOptions
): Pick<LoadedEnvelope, 'post' | 'fields' | 'output'> & { issues: ManifestIssue[] } {
  const placed = fieldList(spec, spec.root, base);
  const fields = placed.map((one) => one.field);
  const checked = checkedPost(postOf(envelope, spec, fields), base, spec.root, options);
  // A `type` the loader derived (a group's rows) isn't written beside the schema
  const derived = (path: string) =>
    spec.elements[path.split('/')[5] ?? '']?.props?.type === undefined;
  const issues = checked.issues.filter((i) => i.code !== 'type-and-schema' || !derived(i.path));
  issues.push(
    ...standardsIssues(
      fields,
      placed.map((one) => one.path)
    )
  );
  const output = spec.elements[spec.root]?.props?.output as ActionOutput | undefined;
  return { post: checked.post, fields: checked.post.fields, ...(output ? { output } : {}), issues };
}

/** A manifest (an envelope, parsed) loaded: merged, spread, picked, checked */
export function loadEnvelope(raw: unknown, options: EnvelopeOptions = {}): LoadedEnvelope {
  if (nestedDeeperThan(raw, MAX_JSON_NESTING))
    return fatal('too-deep', '', String(MAX_JSON_NESTING));
  const child = typeof raw === 'object' && raw !== null && 'extends' in raw;
  if (!isEnvelope(raw) && !child) return fatal('format');
  const shape = shapeIssues(raw, child);
  if (shape.length > 0) return { fields: [], issues: shape };

  const { envelope: merged, issues } = mergedEnvelope(raw as Envelope, options);
  issues.push(...extendsRefIssues(raw));
  if (!merged) return { fields: [], issues };
  const spread = spreadFields(merged);
  const migrated = options.migrate?.(spread.envelope);
  const envelope = migrated?.envelope ?? spread.envelope;
  issues.push(...spread.issues, ...(migrated?.issues ?? []), ...persistIssues(merged));
  const persist = merged.persist ? { persist: validPersist(merged.persist) } : {};
  envelope.body.forEach((entry, b) => {
    issues.push(...limitIssues(entry.spec, `/body/${b}/spec`));
    issues.push(...composeLinkedRefIssues(entry.spec, `/body/${b}/spec/elements`));
    issues.push(...relayIssues(entry.spec, `/body/${b}/spec/elements`));
  });
  if (issues.some((issue) => issue.severity === 'fatal')) return { merged, fields: [], issues };

  const body = options.formats
    ? pickBody(envelope.body, options.formats)
    : { entry: envelope.body[0] as BodyEntry, index: 0 };
  if (!body) {
    issues.push({ severity: 'fatal', code: 'body-format', path: '/body' });
    return { merged, envelope, fields: [], issues, ...persist };
  }
  const { spec } = body.entry;
  const base = `/body/${body.index}/spec/elements`;
  issues.push(...ruleNameIssues(envelope, spec, base));
  if (spec.elements[spec.root]?.type !== POST_TYPE)
    return { merged, envelope, body, fields: [], issues, ...persist };
  const { issues: postIssues, ...post } = postResult(envelope, spec, base, options);
  return { merged, envelope, body, ...post, issues: [...issues, ...postIssues], ...persist };
}

/** A warning for each parent named by bare id (`bare-ref`): it isn't pinned to an author */
function extendsRefIssues(raw: unknown): ManifestIssue[] {
  const named = (raw as Partial<Envelope>).extends;
  const refs = named === undefined ? [] : [named].flat();
  return refs.flatMap((ref, i) =>
    typeof ref === 'string' && isBareRef(ref)
      ? [
          {
            severity: 'warning' as const,
            code: 'bare-ref',
            path: Array.isArray(named) ? `/extends/${i}` : '/extends',
            detail: ref,
          },
        ]
      : []
  );
}

/** Parses JSON text (a NIP-78 event's content) and loads it; too long a text isn't parsed */
export function loadEnvelopeJson(text: string, options?: EnvelopeOptions): LoadedEnvelope {
  if (text.length > MAX_SPEC_TEXT) return fatal('too-large', '', String(MAX_SPEC_TEXT));
  try {
    return loadEnvelope(JSON.parse(text), options);
  } catch {
    return fatal('format');
  }
}

/** The parents `extends` names (local ids or `30078:` addresses), for the caller to resolve */
export const parentRefs = (raw: unknown): string[] => {
  const named = (raw as Partial<Envelope> | null)?.extends;
  return named === undefined ? [] : [named].flat();
};

/** The author a full manifest address names (`30078:<pubkey>:…`), for that parent's own parents */
const authorOfRef = (ref: string): string | undefined => {
  // The pubkey may be written in upper case
  const parts = addressParts(ref.toLowerCase());
  return parts?.kind === 30078 ? parts.pubkey : undefined;
};

/** Finds a parent: `author` is that of the manifest naming it, as far as known */
type ResolveParent = (ref: string, author?: string) => Promise<Envelope | undefined>;
/** The parents resolved so far in one walk; undefined while one is being resolved, or not found */
type DoneParents = Map<string, LoadedEnvelope | undefined>;

/** One parent with its own merged in; once per walk, however many share it (#787) */
async function resolveParent(
  ref: string,
  resolve: ResolveParent,
  options: EnvelopeOptions,
  seen: ReadonlySet<string>,
  author: string | undefined,
  done: DoneParents
): Promise<LoadedEnvelope> {
  if (seen.has(ref)) return fatal('extends-cycle', '/extends', ref);
  const own = authorOfRef(ref);
  // A bare id is another manifest for another author
  const key = own ? ref : `${author ?? ''}|${ref}`;
  if (!done.has(key)) {
    if (seen.size >= MAX_EXTENDS_DEPTH)
      return fatal('extends-too-deep', '/extends', String(MAX_EXTENDS_DEPTH));
    if (done.size >= MAX_EXTENDS_PARENTS)
      return fatal('extends-too-many', '/extends', String(MAX_EXTENDS_PARENTS));
    done.set(key, undefined);
    const found = await resolve(ref, author);
    const within = new Set([...seen, ref]);
    if (found)
      done.set(key, await resolveEnvelope(found, resolve, options, within, own ?? author, done));
  }
  const missing = { severity: 'event', code: 'parent-missing', path: '/extends', detail: ref };
  return done.get(key) ?? { fields: [], issues: [missing as ManifestIssue] };
}

/**
 * Loads a manifest with its parents: `resolve` finds each (a registered one, or fetched from
 * relays), whose own parents are resolved the same way; a cycle stops with an issue. `resolve`
 * also gets the author of the manifest that names the parent, as far as known (`author` for this
 * one; a parent named by its `30078:<pubkey>:…` address passes that pubkey to its own parents, a
 * bare id the same author), so a bare id deep in a chain is looked up at its own author (#705).
 * A parent that several share is resolved once, and too many levels or parents are fatal (#787):
 * each is a request to the reader's relays. `done`: the parents of this walk, for its own calls
 */
export async function resolveEnvelope(
  raw: unknown,
  resolve: ResolveParent,
  options: Omit<EnvelopeOptions, 'parents'> = {},
  seen: ReadonlySet<string> = new Set(),
  author?: string,
  done: DoneParents = new Map()
): Promise<LoadedEnvelope> {
  const parents: Envelope[] = [];
  const issues: ManifestIssue[] = [];
  const own = { ...options, formats: undefined, migrate: undefined };
  for (const ref of parentRefs(raw)) {
    const parent = await resolveParent(ref, resolve, own, seen, author, done);
    const fatals = parent.issues.filter((issue) => issue.severity === 'fatal');
    // Nothing is loaded after a fatal one, so no further parent is asked for
    if (fatals.length > 0) return { fields: [], issues: [...issues, ...fatals] };
    if (parent.merged) parents.push(parent.merged);
    // A parent's own missing parent leaves out fields here too
    issues.push(...parent.issues.filter((issue) => issue.code === 'parent-missing'));
  }
  const loaded = loadEnvelope(raw, { ...options, parents });
  // A missing parent is named above; the loader's own `parent-missing` would repeat it
  const rest =
    parents.length === 0 ? loaded.issues.filter((i) => i.code !== 'parent-missing') : loaded.issues;
  return { ...loaded, issues: [...issues, ...rest] };
}

/**
 * The post of a post type written in code (a package's built-in one, e.g. the standard kind 1
 * post): its envelope loaded with its parents. Throws when it doesn't load: a bug in that code
 */
export function builtInPost(
  envelope: Envelope,
  parents: readonly Envelope[] = []
): NostrPostManifest {
  const { post, issues } = loadEnvelope(envelope, { parents });
  const fatal = issues.filter((issue) => issue.severity === 'fatal');
  if (!post || fatal.length > 0) {
    const found = fatal.map((issue) => `${issue.code} ${issue.path}`).join('; ');
    throw new Error(`${envelope.id} doesn't load: ${found || 'not a post type'}`);
  }
  return post;
}
