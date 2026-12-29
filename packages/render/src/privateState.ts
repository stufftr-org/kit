/**
 * @stufftr/render/privateState - Which state is the reader's own (review on #705): what is
 * typed or shown in a post (`/post`), who reads (`/host/user`), the group the page runs in
 * (`/host/space`), a private post being shown (`/host/event` when `private`), and kept
 * values a group shares. A prop computed from it never goes to relays the spec chose: such an element reads
 * from the reader's relays. The spec's own data (its `state`, filters picked from its options, kept or not) is
 * no secret: reading a page's relay already tells it what is looked at, as visiting a website
 * does.
 *
 * The paths an expression reads are found without running it; one whose source can't be told
 * (an unknown directive, `$item` outside a known repeat) counts as private.
 */

import type { Spec, StateModel } from '@json-render/core';
import { escapePointer } from '@stufftr/core/helpers/json';
import { writtenPlaceholders } from '@stufftr/core/helpers/placeholders';
import { mayRead } from '@stufftr/core/helpers/stores';
import { overlaps } from '@stufftr/json-render-lit/runtime';
import type { ComponentLookup } from './components';
import type { RepeatScope } from './runtime';

/** State paths that are always the reader's own */
export const PRIVATE_STATE: readonly string[] = ['/post', '/host/user', '/host/space'];

/** An unknown source: counts as private */
const UNKNOWN = '';

const KNOWN = new Set([
  '$and',
  '$or',
  '$id',
  '$state',
  '$bindState',
  '$item',
  '$bindItem',
  '$index',
  '$cond',
  '$then',
  '$else',
  '$computed',
  '$template',
]);

const itemPath = (base: string | undefined, path: string): string =>
  base === undefined ? UNKNOWN : path === '' ? base : `${base}/${path}`;

/** The paths a `$template`'s `${…}` read: absolute ones, else the repeat item's field or `/<it>` */
const templatePaths = (template: string, base: string | undefined): string[] =>
  writtenPlaceholders(template).flatMap((raw) =>
    raw.startsWith('/') ? [raw] : [`/${raw}`, ...(base === undefined ? [] : [itemPath(base, raw)])]
  );

/** The paths each directive that names a source reads, from its value */
const SOURCES: Record<string, (inner: unknown, base: string | undefined) => string[]> = {
  $state: (inner) => [typeof inner === 'string' ? inner : UNKNOWN],
  $bindState: (inner) => [typeof inner === 'string' ? inner : UNKNOWN],
  $item: (inner, base) => [typeof inner === 'string' ? itemPath(base, inner) : UNKNOWN],
  $bindItem: (inner, base) => [typeof inner === 'string' ? itemPath(base, inner) : UNKNOWN],
  $template: (inner, base) => (typeof inner === 'string' ? templatePaths(inner, base) : [UNKNOWN]),
};

/** What one key of an expression reads: its source, an unknown directive, or what is inside */
const keyPaths = (key: string, inner: unknown, base: string | undefined): string[] => {
  const source = SOURCES[key];
  if (source) return source(inner, base);
  if (key.startsWith('$') && !KNOWN.has(key)) return [UNKNOWN];
  return readPaths(inner, base);
};

/**
 * The state paths `value` reads (`$state`, `$bindState`, `$template`'s parts, `$item` and
 * `$bindItem` under the repeat's `base`, inside `$cond` and `$computed`'s args); `''` for a
 * source it can't tell
 */
export function readPaths(value: unknown, base?: string): string[] {
  if (Array.isArray(value)) return value.flatMap((item) => readPaths(item, base));
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => keyPaths(key, inner, base));
}

/** The private paths of a page now: the fixed ones, a private post shown, and those given (`kept`) */
export function privatePaths(state: StateModel, kept: readonly string[] = []): string[] {
  const host = state.host as { event?: { private?: boolean } } | undefined;
  return [...PRIVATE_STATE, ...(host?.event?.private ? ['/host/event'] : []), ...kept];
}

/** Whether `value` reads any of `private` (or something it can't tell) */
export const readsPrivate = (
  value: unknown,
  privates: readonly string[],
  scope?: RepeatScope
): boolean =>
  readPaths(value, scope?.basePath).some(
    (path) => path === UNKNOWN || privates.some((prefix) => overlaps(path, prefix))
  );

/**
 * A path a component keeps private (`stores`), read where its contract names no reader: by an
 * element that gets only `true`, or by another component that takes it
 */
export interface PrivateRead {
  /** Where it is read, in the spec */
  at: string;
  path: string;
  /** The type of the component that keeps it private */
  by: string;
}

const bindingOf = (value: unknown): string | undefined => {
  const path = (value as { $bindState?: unknown } | null)?.$bindState;
  return typeof path === 'string' ? path : undefined;
};

/** The props and actions of `spec` that read a private path, for its author */
export function privateReads(spec: Spec, lookup: ComponentLookup): PrivateRead[] {
  const entries = Object.entries(spec.elements).map(([id, element]) => ({
    id,
    element,
    props: Object.entries((element.props ?? {}) as Record<string, unknown>),
    takes: new Set(lookup(element.type)?.private),
    stored: lookup(element.type)?.stored ?? {},
  }));
  const kept = entries.flatMap(({ element, props, takes, stored }) =>
    props.flatMap(([name, value]) => {
      const path = takes.has(name) ? bindingOf(value) : undefined;
      return path === undefined ? [] : [{ path, by: element.type, spec: stored[name] }];
    })
  );
  /** Another component's data taken by one its contract doesn't name */
  const taken = (type: string, value: unknown, at: string): PrivateRead[] => {
    const path = bindingOf(value);
    const found = kept.find(
      (other) =>
        other.path === path && other.by !== type && !!other.spec && !mayRead(other.spec, type)
    );
    return found ? [{ at, path: found.path, by: found.by }] : [];
  };
  const reads = (value: unknown, at: string): PrivateRead[] => {
    const paths = readPaths(value).filter((path) => path !== UNKNOWN);
    const found = kept.find(({ path }) => paths.some((read) => overlaps(read, path)));
    return found ? [{ at, path: found.path, by: found.by }] : [];
  };
  return entries.flatMap(({ id, element, props, takes }) => {
    const at = `/elements/${escapePointer(id)}`;
    return [
      ...props.flatMap(([name, value]) => {
        const prop = `${at}/props/${escapePointer(name)}`;
        return takes.has(name) ? taken(element.type, value, prop) : reads(value, prop);
      }),
      ...(element.on ? reads(element.on, `${at}/on`) : []),
    ];
  });
}
