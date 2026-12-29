/**
 * The removable filters of a list element (#700), shared by <str-post-feed> and the calendar's
 * agenda: the scope with the reader's override, the locks, the spam filter, and the bar.
 */

import type { PostFilter } from '@stufftr/manifest/listFilters';
import {
  type AddedFilter,
  isChanged,
  type ListScope,
  lockedFilters,
  type ScopeOverride,
  withOverride,
} from '@stufftr/manifest/listScope';
import { filterSpam } from '@stufftr/posts';
import { html, nothing, type TemplateResult } from 'lit';
import type { ScopeChangeDetail } from './listFilters';
import type { ListFiltersMessages } from './listFiltersMessages';
import './listFilters';

/** What a list element keeps of the reader's changes */
export interface ScopeHost {
  /** Shows the bar (the components of a page set it; a bare element shows none) */
  filterBar?: boolean;
  /** The manifest's lock: `true` (all) or the names of the filters */
  lockFilters?: unknown;
  /** The host app's lock, which wins over the manifest's */
  hostLockFilters?: unknown;
  _override?: ScopeOverride;
  _spamOff?: boolean;
  /** Filters spam whatever its own scope (an agenda's widened list in its feed) */
  spamFilter?: boolean;
  /** What the page sets for all of its filters, and its kinds: the bar's details */
  within?: PostFilter;
  kinds?: number[];
}

/** The scope the list loads: its props with the reader's changes */
export const effectiveScope = (host: ScopeHost, scope: ListScope): ListScope =>
  withOverride(scope, host._override);

/** A widened list's events without spam, unless the reader turned the filter off */
export const scopedEvents = <T extends { pubkey: string }>(host: ScopeHost, events: T[]): T[] =>
  host.spamFilter || (isChanged(host._override) && !host._spamOff) ? filterSpam(events) : events;

/** The bar, or nothing; `changed` gets the reader's change */
export function scopeBar(
  host: ScopeHost,
  scope: ListScope,
  filters: readonly AddedFilter[],
  changed: (detail: ScopeChangeDetail) => void,
  messages?: Partial<ListFiltersMessages>
): TemplateResult | typeof nothing {
  if (!host.filterBar) return nothing;
  return html`<str-list-filters
    exportparts="container: filters, button, input"
    .scope=${scope}
    .override=${host._override}
    .within=${{ ...host.within, ...(host.kinds ? { kinds: host.kinds } : {}) }}
    .filters=${filters}
    .locked=${lockedFilters(host.lockFilters, host.hostLockFilters)}
    ?spam-off=${!!host._spamOff}
    .messages=${messages ?? {}}
    @str-scope-change=${(e: CustomEvent<ScopeChangeDetail>) => changed(e.detail)}
  ></str-list-filters>`;
}

/** A list's heading (`label`, #698): nothing without one */
export const listLabel = (label?: string): TemplateResult | typeof nothing =>
  label ? html`<h3 class="str-title" part="title">${label}</h3>` : nothing;
