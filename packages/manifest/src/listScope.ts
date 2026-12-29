/**
 * @stufftr/manifest/listScope - The reader's changes to a list's scope (#700, #1028): a list (a
 * feed, an agenda) shows a community's posts by its filters, and the reader may remove or change
 * their conditions, to see beyond the community, then reset to the manifest's.
 *
 * A post matches any of the filters (or), in each every condition (and), and is at the list's
 * place. Only what is in `filters`, and the place, can be changed; what the page sets beside them
 * (the post linked to, kinds, the post type) never is. A change is the list's own override, not the
 * page's state: Reset gives back its props. Locks: `true` (all) or names; the host app's lock wins
 * over the manifest's.
 */

import { isValidGeohash } from '@stufftr/core/helpers/geohash';
import { hasPlace, type ListPlace } from '@stufftr/core/helpers/placeArea';
import type { ListRef, PostFilter } from './listFilters';

/** What a condition is about: whose posts, where, their topic, in a calendar, about what, going to */
export const SCOPE_FILTERS = ['authors', 'area', 'topic', 'calendar', 'links', 'rsvp'] as const;
export type ScopeFilter = (typeof SCOPE_FILTERS)[number];

/** What the reader may add */
export const ADDED_FILTERS = ['authors', 'area', 'topic', 'calendar'] as const;
export type AddedFilter = (typeof ADDED_FILTERS)[number];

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
  rsvp: 'rsvp',
};

const KEY_OF = { authors: 'authors', topic: '#t', calendar: 'addresses' } as const;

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

/** The filters with conditions to show, in order */
export const scopeLines = (scope: ListScope): ScopeLine[] =>
  (scope.filters ?? [])
    .map((filter, index) => ({ index, conditions: conditionsOf(filter) }))
    .filter((line) => line.conditions.length > 0);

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
  const gone = conditionsOf(changed).length === 0 && scopeLines(scope).length > 1;
  filters.splice(index, 1, ...(gone ? [] : [changed]));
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
  !(scope.filters ?? []).some((filter) => isSet(filter[KEY_OF[name]]));

/**
 * Adds a condition (a topic, a list of people, a calendar): `and` to every filter, `or` as a value
 * more where the only filter has such already, else as a filter of its own. A place is the list's
 */
export function addCondition(
  scope: ListScope,
  name: AddedFilter,
  value: string | ListPlace,
  join: 'and' | 'or' = 'or'
): ScopeOverride {
  if (name === 'area')
    return { ...scope, place: typeof value === 'string' ? placeFromText(value) : value };
  if (typeof value !== 'string') return scope;
  const key = KEY_OF[name];
  // A calendar is a list: its events are what is shown
  const added: string | ListRef = name === 'calendar' ? { $list: value } : value;
  const filters = scope.filters ?? [];
  const [only] = filters;
  if (!only || (filters.length === 1 && conditionsOf(only).length === 0))
    return { ...scope, filters: [{ ...only, [key]: [added] }] };
  if (join === 'and' && canNarrow(scope, name))
    return { ...scope, filters: filters.map((filter) => ({ ...filter, [key]: [added] })) };
  const values = filters.length === 1 ? [only[key]].flat().filter(isSet) : [];
  return values.length > 0
    ? { ...scope, filters: [{ ...only, [key]: [...values, added] }] }
    : { ...scope, filters: [...filters, { [key]: [added] }] };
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
