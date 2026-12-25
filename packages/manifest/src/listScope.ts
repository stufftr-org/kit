/**
 * @stufftr/manifest/listScope - The reader's changes to a list's scope (#700): a list (a feed, an
 * agenda) shows a community's posts by its filters, and the reader may remove or change the ones
 * that scope it, to see beyond the community, then reset to the manifest's.
 *
 * Only scope filters are removable: `authors` (people), `area` (`#g`), `topic` (`#t`),
 * `calendar`. Structural ones never are: the post linked to (`#a`, `#e`), kinds, the post type.
 * A change is the list's own override, not the page's state: Reset gives back its props, static
 * or bound. Locks: `true` (all) or names; the host app's lock wins over the manifest's.
 */

export const SCOPE_FILTERS = ['authors', 'area', 'topic', 'calendar'] as const;
export type ScopeFilter = (typeof SCOPE_FILTERS)[number];

/** A list's scope, as its element has it */
export interface ListScope {
  /** Pubkeys, or addresses of lists of people */
  authors?: string | readonly string[];
  /** Relay tag filters (`{ "#g": [...], "#t": [...] }`) */
  tagFilters?: Readonly<Record<string, readonly string[]>>;
  /** One calendar's address */
  calendar?: string;
}

/** What the reader changed: filters removed, and filters set to values of their own */
export interface ScopeOverride {
  removed?: readonly ScopeFilter[];
  set?: Partial<Record<ScopeFilter, readonly string[]>>;
}

const TAG_OF: Partial<Record<ScopeFilter, string>> = { area: '#g', topic: '#t' };

const list = (value: unknown): string[] =>
  [value].flat().filter((v): v is string => typeof v === 'string' && v !== '');

/** A scope filter's values in a scope (none: it isn't set) */
export function scopeValues(scope: ListScope, name: ScopeFilter): string[] {
  if (name === 'authors') return list(scope.authors);
  if (name === 'calendar') return list(scope.calendar);
  const tag = TAG_OF[name];
  return tag ? list(scope.tagFilters?.[tag]) : [];
}

/** The scope filters that are set, in order, with their values */
export const activeFilters = (scope: ListScope): { name: ScopeFilter; values: string[] }[] =>
  SCOPE_FILTERS.map((name) => ({ name, values: scopeValues(scope, name) })).filter(
    (filter) => filter.values.length > 0
  );

/** The scope with the reader's changes */
export function withOverride(scope: ListScope, override: ScopeOverride | undefined): ListScope {
  if (!override) return scope;
  const value = (name: ScopeFilter): string[] =>
    override.set?.[name]
      ? [...(override.set[name] ?? [])]
      : override.removed?.includes(name)
        ? []
        : scopeValues(scope, name);
  const tagFilters: Record<string, readonly string[]> = { ...scope.tagFilters };
  for (const [name, tag] of Object.entries(TAG_OF) as [ScopeFilter, string][]) {
    const values = value(name);
    if (values.length > 0) tagFilters[tag] = values;
    else delete tagFilters[tag];
  }
  const authors = value('authors');
  const [calendar] = value('calendar');
  return {
    ...(authors.length > 0 ? { authors } : {}),
    ...(Object.keys(tagFilters).length > 0 ? { tagFilters } : {}),
    ...(calendar ? { calendar } : {}),
  };
}

/** Removes a filter (or one of its values) */
export function removeFilter(
  scope: ListScope,
  override: ScopeOverride | undefined,
  name: ScopeFilter,
  value?: string
): ScopeOverride {
  const current = scopeValues(withOverride(scope, override), name);
  const rest = value === undefined ? [] : current.filter((v) => v !== value);
  const { [name]: _gone, ...set } = override?.set ?? {};
  const removed = [...new Set([...(override?.removed ?? []), name])];
  return rest.length > 0
    ? { removed: override?.removed ?? [], set: { ...set, [name]: rest } }
    : { removed, set };
}

/** Adds a value to a filter (a town, a topic, a list of people, a calendar: one at a time) */
export function addFilter(
  scope: ListScope,
  override: ScopeOverride | undefined,
  name: ScopeFilter,
  value: string
): ScopeOverride {
  const current = scopeValues(withOverride(scope, override), name);
  const values = name === 'calendar' ? [value] : [...new Set([...current, value])];
  return { removed: override?.removed ?? [], set: { ...override?.set, [name]: values } };
}

/** Whether the reader widened or changed the list (its scope isn't the manifest's) */
export const isChanged = (override: ScopeOverride | undefined): boolean =>
  !!override && ((override.removed?.length ?? 0) > 0 || Object.keys(override.set ?? {}).length > 0);

/**
 * The filters the reader can't change: the host app's lock if it set one (`true` or names), else
 * the manifest's
 */
export function lockedFilters(manifestLock: unknown, hostLock?: unknown): Set<ScopeFilter> {
  const lock = hostLock !== undefined && hostLock !== null ? hostLock : manifestLock;
  if (lock === true) return new Set(SCOPE_FILTERS);
  return new Set(
    list(lock).filter((name): name is ScopeFilter =>
      (SCOPE_FILTERS as readonly string[]).includes(name)
    )
  );
}
