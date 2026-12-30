/**
 * @stufftr/manifest/listScope - The reader's changes to a list's scope (#700, #1028): a list (a
 * feed, an agenda) shows a community's posts by its filters, and the reader may remove or change
 * their conditions, to see beyond the community, then reset to the manifest's.
 *
 * A post matches any of the filters (or), in each every condition (and), and is at the list's
 * place. Only what is in `filters`, and the place, can be changed; what the page sets beside them
 * (kinds, the post type) is shown as details (`scopeDetails`), never changed. A change is the list's own override, not the
 * page's state: Reset gives back its props. Locks: `true` (all) or names; the host app's lock wins
 * over the manifest's.
 */

import { isValidGeohash } from '@stufftr/core/helpers/geohash';
import { hasPlace, type ListPlace } from '@stufftr/core/helpers/placeArea';
import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import type { PostFilter } from './listFilters';

/**
 * What a condition is about: whose posts, where, their topic, in a calendar, about what, who goes
 * there, of which post type; and the details `kind`, `post`, `text` and `time`
 */
export const SCOPE_FILTERS = [
  'authors',
  'area',
  'topic',
  'calendar',
  'links',
  'rsvp',
  'postType',
  'kind',
  'post',
  'text',
  'time',
] as const;
export type ScopeFilter = (typeof SCOPE_FILTERS)[number];

/** What the reader may add */
export const ADDED_FILTERS = ['authors', 'area', 'topic', 'calendar', 'rsvp', 'postType'] as const;
export type AddedFilter = (typeof ADDED_FILTERS)[number];

/** People (pubkeys, or lists) and which of their answers to events: an agenda's `rsvp` */
export interface ScopeRsvp {
  authors: string;
  status: readonly string[];
}
export type AddedValue = string | ListPlace | ScopeRsvp;

/** A list's scope, as its element has it */
export interface ListScope {
  filters?: readonly PostFilter[];
  place?: ListPlace;
}

/** The scope as the reader changed it, in place of the list's own */
export type ScopeOverride = ListScope;

const NAME_OF: Readonly<Record<string, ScopeFilter>> = {
  authors: 'authors',
  '#g': 'area',
  place: 'area',
  '#t': 'topic',
  addresses: 'calendar',
  links: 'links',
  '#a': 'links',
  '#e': 'links',
  '#i': 'links',
  '#r': 'links',
  '#p': 'links',
  '#P': 'links',
  rsvp: 'rsvp',
  postType: 'postType',
  manifests: 'postType',
  kinds: 'kind',
  ids: 'post',
  search: 'text',
  since: 'time',
  until: 'time',
};

/** What few readers need to see: hidden until asked for, unless a filter has nothing else */
const DETAILS: ReadonlySet<ScopeFilter> = new Set(['kind', 'post', 'text', 'time']);

/** The keys a condition is written under */
const KEYS_OF: Readonly<Record<Exclude<AddedFilter, 'area'>, readonly string[]>> = {
  authors: ['authors'],
  topic: ['#t'],
  calendar: ['addresses'],
  rsvp: ['rsvp'],
  postType: ['postType', 'manifests'],
};

/** One condition of a filter, with each of its values */
export interface ScopeCondition {
  name: ScopeFilter;
  /** The filter's key: `authors`, `#t` */
  key: string;
  values: readonly unknown[];
}

/** One filter of a scope: its place among them, and the conditions a reader sees */
export interface ScopeLine {
  index: number;
  conditions: ScopeCondition[];
}

const isSet = (value: unknown): boolean => value !== undefined && value !== null && value !== '';

const conditionsOf = (filter: PostFilter): ScopeCondition[] =>
  Object.entries(filter)
    .flatMap(([key, value]) => {
      const name = NAME_OF[key];
      const values = [value].flat().filter(isSet);
      return name && values.length > 0 ? [{ name, key, values }] : [];
    })
    .sort((a, b) => SCOPE_FILTERS.indexOf(a.name) - SCOPE_FILTERS.indexOf(b.name));

const isDetail = ({ name }: ScopeCondition): boolean => DETAILS.has(name);

/** A filter's conditions without the details; one of several with nothing else shows those */
function shownConditions(filter: PostFilter, several: boolean): ScopeCondition[] {
  const all = conditionsOf(filter);
  const main = all.filter((condition) => !isDetail(condition));
  return main.length === 0 && several ? all : main;
}

/** The filters with conditions to show, in order */
export const scopeLines = ({ filters = [] }: ListScope): ScopeLine[] =>
  filters
    .map((filter, index) => ({
      index,
      conditions: shownConditions(filter, filters.length > 1),
    }))
    .filter((line) => line.conditions.length > 0);

/**
 * What `scopeLines` leaves out: the filters' details, and what the page sets for all of them
 * (`within`: its post type, kinds). The post linked to isn't told: the page is about it
 */
export function scopeDetails(
  { filters = [] }: ListScope,
  within: PostFilter = {}
): ScopeCondition[] {
  const lines = scopeLines({ filters });
  const hidden = filters.flatMap((filter, index) => {
    const shown = lines.find((line) => line.index === index)?.conditions ?? [];
    return conditionsOf(filter).filter(({ key }) => !shown.some((other) => other.key === key));
  });
  const page = conditionsOf(within).filter((c) => c.name === 'postType' || isDetail(c));
  const all = [...page, ...hidden];
  return all.filter((c, index) => all.findIndex((other) => same(c, other)) === index);
}

/** The scope the list loads: the reader's, else its own */
export const withOverride = (scope: ListScope, override: ScopeOverride | undefined): ListScope =>
  override ?? scope;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Whether the reader widened or changed the list (its scope isn't the manifest's) */
export const isChanged = (override: ScopeOverride | undefined): boolean => override !== undefined;

/**
 * Removes a value of a filter's condition; with its last value the condition, and with its last
 * condition one of several filters (removing the only one's shows more, not nothing)
 */
export function removeCondition(
  scope: ListScope,
  index: number,
  key: string,
  value: unknown
): ScopeOverride {
  const filters = [...(scope.filters ?? [])];
  const { [key as keyof PostFilter]: current, ...others } = filters[index] ?? {};
  const rest = [current].flat().filter((v) => isSet(v) && !same(v, value));
  const changed = (rest.length > 0 ? { ...others, [key]: rest } : others) as PostFilter;
  const left = conditionsOf(changed).filter((condition) => !isDetail(condition));
  const gone = left.length === 0 && scopeLines(scope).length > 1;
  filters.splice(index, 1, ...(gone ? [] : [changed]));
  return { ...scope, filters };
}

const valueAt = (filter: PostFilter, key: string): unknown =>
  (filter as Readonly<Record<string, unknown>>)[key];

/** Puts another value in the place of one: e.g. only who may go, instead of all who answered */
export function replaceCondition(
  scope: ListScope,
  index: number,
  key: string,
  value: unknown,
  next: unknown
): ScopeOverride {
  const change = (filter: PostFilter): PostFilter => {
    const values = [valueAt(filter, key)].flat().map((v) => (same(v, value) ? next : v));
    return { ...filter, [key]: values } as PostFilter;
  };
  const filters = (scope.filters ?? []).map((filter, at) =>
    at === index ? change(filter) : filter
  );
  return { ...scope, filters };
}

/** Removes the list's place */
export const removePlace = ({ place: _, ...scope }: ListScope): ScopeOverride => scope;

/** A place typed: a geohash, or a name */
export const placeFromText = (text: string): ListPlace =>
  isValidGeohash(text) && /\d/.test(text) ? { near: text } : { names: [text] };

/**
 * Whether a condition can be added to every filter ("and"): not where one has such already, as
 * Nostr can't ask for posts with two topics, only with either
 */
export const canNarrow = (scope: ListScope, name: AddedFilter): boolean =>
  name !== 'area' &&
  scopeLines(scope).length > 0 &&
  !(scope.filters ?? []).some((filter) => KEYS_OF[name].some((key) => isSet(valueAt(filter, key))));

/** A value as its filter has it, and under which key */
function addedValue(
  name: Exclude<AddedFilter, 'area'>,
  value: string | ScopeRsvp
): { key: string; added: unknown } {
  const [key = name] = KEYS_OF[name];
  // A calendar is a list: its events are what is shown
  if (name === 'calendar') return { key, added: { $list: value } };
  if (name !== 'postType') return { key, added: value };
  const address = parseAddress(String(value));
  return address ? { key, added: formatAddress(address) } : { key: 'manifests', added: value };
}

/**
 * Adds a condition (a topic, a list of people, a calendar, whose answers, a post type): `and` to
 * every filter, `or` as a value more where the only filter has such already, else as a filter of its own. A place is the list's
 */
export function addCondition(
  scope: ListScope,
  name: AddedFilter,
  value: AddedValue,
  join: 'and' | 'or' = 'or'
): ScopeOverride {
  if (name === 'area') {
    const place = typeof value === 'string' ? placeFromText(value) : (value as ListPlace);
    return { ...scope, place };
  }
  const { key, added } = addedValue(name, value as string | ScopeRsvp);
  const filters = scope.filters ?? [];
  const withAdded = (filter: PostFilter | undefined, values: unknown[]) =>
    ({ ...filter, [key]: [...values, added] }) as PostFilter;
  const [only] = filters;
  if (!only || (filters.length === 1 && scopeLines(scope).length === 0))
    return { ...scope, filters: [withAdded(only, [])] };
  if (join === 'and' && canNarrow(scope, name))
    return { ...scope, filters: filters.map((filter) => withAdded(filter, [])) };
  const values = filters.length === 1 ? [valueAt(only, key)].flat().filter(isSet) : [];
  return values.length > 0
    ? { ...scope, filters: [withAdded(only, values)] }
    : { ...scope, filters: [...filters, withAdded(undefined, [])] };
}

/** Whether a list has a place to show */
export const placeOf = (scope: ListScope): ListPlace | undefined =>
  hasPlace(scope.place) ? scope.place : undefined;

/**
 * The filters the reader can't change: the host app's lock if it set one (`true` or names), else
 * the manifest's
 */
export function lockedFilters(manifestLock: unknown, hostLock?: unknown): Set<ScopeFilter> {
  const lock = hostLock !== undefined && hostLock !== null ? hostLock : manifestLock;
  if (lock === true) return new Set(SCOPE_FILTERS);
  return new Set(
    [lock]
      .flat()
      .filter((name): name is ScopeFilter => (SCOPE_FILTERS as readonly unknown[]).includes(name))
  );
}
