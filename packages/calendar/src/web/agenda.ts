/**
 * @stufftr/calendar - <str-calendar-agenda>
 *
 * NIP-52 calendar events of a date window under day headings, sorted by when they start, or a
 * month as a grid above its list (`view="month"`). Previous / Today / Next move the window.
 * Which events: those matching any of its `filters` (Nostr's, with `$list` and our keys: people,
 * topics, calendars, what somebody is going to; `AgendaFilter`), around its `place`.
 *
 * It is a <str-post-feed> with the agenda as its layout, so events keep their comments,
 * reactions and actions (RSVP, Add to calendar, .ics). Fires `str-calendar-agenda-change`
 * ({ from, days, view }) when the window moves.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { CALENDAR_KIND } from '@stufftr/list';
import type { Envelope } from '@stufftr/manifest/envelope';
import { type ListPlace, listRefsOf, type PostFilter } from '@stufftr/manifest/listFilters';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { baseStyles, type FeedLayout, feedStyle } from '@stufftr/web';
import type { ScopeChangeDetail } from '@stufftr/web/list-filters';
import type { ListFiltersMessages } from '@stufftr/web/list-filters-messages';
import { effectiveScope, listLabel, scopeBar } from '@stufftr/web/list-scope-bar';
import '@stufftr/web';
import {
  ADDED_FILTERS,
  isChanged,
  type ListScope,
  type ScopeOverride,
} from '@stufftr/manifest/listScope';
import { strExportParts } from '@stufftr/ui';
import { StrElement } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type AgendaWindow, formatWindowRange, shiftWindow } from '../agenda';
import {
  type AgendaFilter,
  agendaFilters,
  isInAgenda,
  type ResolvedAgenda,
  resolveAgenda,
} from '../agendaQuery';
import { CALENDAR_EVENT_MANIFEST } from '../calendarManifest';
import { agendaWindowFor, formatMonth, monthOf, shiftMonth } from '../month';
import './agendaDays';
import { type AgendaMessages, DEFAULT_AGENDA_MESSAGES } from './agendaMessages';
import { agendaStyles } from './agendaStyles';

/** Properties that change which events are the agenda's, and the days shown */
const SOURCE_PROPERTIES = ['filters', 'within', 'place', 'kinds', '_override'];
const WINDOW_PROPERTIES = ['from', 'days', 'view', 'timeZone', 'eventZones'];

/** The maintainers of the calendars shown, whose update comments apply to their events */
const calendarOwners = ({ filters = [] }: ListScope): string[] | undefined => {
  const owners = filters
    .flatMap((filter) => listRefsOf(filter.addresses))
    .flatMap((address) => {
      const { kind, pubkey } = parseAddress(address) ?? {};
      return kind === CALENDAR_KIND && pubkey ? [pubkey] : [];
    });
  return owners.length > 0 ? [...new Set(owners)] : undefined;
};

@customElement('str-calendar-agenda')
export class NostrCalendarAgenda extends StrElement {
  static override styles = [baseStyles, feedStyle, agendaStyles];

  /** First day, `YYYY-MM-DD` (in month view: a day of the month). Default: today */
  @property() from?: string;
  /** Number of days (default 30, at most 366); in month view the month's */
  @property({ type: Number }) days?: number;
  /** `month`: the month as a grid above its list */
  @property() view: 'list' | 'month' = 'list';
  /** IANA time zone of the days. Default: the viewer's */
  @property({ attribute: 'time-zone' }) timeZone?: string;
  /** Events on the days and at the times of their own zone (`start_tzid`), e.g. a city's gigs */
  @property({ type: Boolean, attribute: 'event-zones' }) eventZones = false;
  /**
   * Nostr filters, of which an event matches any (#1028), e.g.
   * `[{ "addresses": { "$list": "31924:<pubkey>:<d-tag>" } }, { "#t": ["punk"] }]`
   */
  @property({ type: Array }) filters?: readonly AgendaFilter[];
  /** What holds for all of its filters */
  @property({ attribute: false }) within?: PostFilter;
  /** Only events around a place, or naming it: `{ "near": "u2fkb", "names": ["Prague", "Praha"] }` */
  @property({ type: Object }) place?: ListPlace;
  /** Default 31922 and 31923 */
  @property({ type: Array }) kinds?: number[];
  /** The list's heading */
  @property() label?: string;
  @property({ type: Array }) relays?: string[];
  /** `false`: its posts don't read their post types from the relays those name (`StrPost`'s) */
  @property({ attribute: false }) manifestRelays?: boolean;
  /** Default CALENDAR_EVENT_MANIFEST */
  @property({ attribute: false }) manifest: NostrPostManifest = CALENDAR_EVENT_MANIFEST;
  /** Post types as written, for events that name them (`<str-post-feed .envelope>`) */
  @property({ attribute: false }) envelope?: Envelope | readonly Envelope[];
  @property({ type: Boolean }) editable = false;
  @property({ type: Boolean, attribute: 'comments-enabled' }) commentsEnabled = true;
  @property({ type: Boolean, attribute: 'reactions-enabled' }) reactionsEnabled = true;
  @property({ attribute: false }) messages: Partial<AgendaMessages> = {};
  /**
   * The app's page of an event, e.g. `(address) => '#/event/' + encodeNaddr(address)`: rows link
   * there. Without it a row's title opens the event under it
   */
  @property({ attribute: false }) eventHref?: (address: string) => string;
  /** Events as previews in boxes this high (px) instead of rows, and at least this wide (#801) */
  @property({ type: Number, attribute: 'item-height' }) itemHeight?: number;
  @property({ type: Number, attribute: 'item-width' }) itemWidth?: number;
  /** Removable filters (#700): the bar, the manifest's lock and the host app's */
  @property({ type: Boolean, attribute: 'filter-bar' }) filterBar = false;
  @property({ attribute: false }) lockFilters?: unknown;
  @property({ attribute: false }) hostLockFilters?: unknown;
  @property({ attribute: false }) filterMessages?: Partial<ListFiltersMessages>;
  @state() _override?: ScopeOverride;
  @state() _spamOff = false;

  /** What its filters stand for, once their lists are read */
  @state() _source?: ResolvedAgenda;
  _sourceLoads = 0;
  @state() _filters?: FetchFilter[];

  /** The window the shown events were loaded for: kept while the next one loads */
  _shownWindow?: AgendaWindow;

  get _m(): AgendaMessages {
    return { ...DEFAULT_AGENDA_MESSAGES, ...this.messages };
  }

  /** The props' scope, and the one loaded: with the reader's changes */
  get _ownScope(): ListScope {
    return {
      ...(this.filters ? { filters: this.filters as readonly PostFilter[] } : {}),
      ...(this.place ? { place: this.place } : {}),
    };
  }

  get _scope(): ListScope {
    return effectiveScope(this, this._ownScope);
  }

  /** The filters and place it shows now, with the reader's changes, e.g. to share the same events */
  get shownScope(): ListScope {
    return this._scope;
  }

  get _window(): AgendaWindow {
    const window = agendaWindowFor(this.from, this.days, this.timeZone, this.view);
    return this.eventZones ? { ...window, eventZones: true } : window;
  }

  override willUpdate(changed: Map<string, unknown>): void {
    // Again when the relays change (a named relay connected after the reader's answer, #705 review)
    const relays = changed.has('relays') && changed.get('relays') !== undefined;
    if (!this.hasUpdated || relays || SOURCE_PROPERTIES.some((key) => changed.has(key))) {
      this._source = undefined;
      void this._loadSource();
    }
    if (changed.has('_source') || WINDOW_PROPERTIES.some((key) => changed.has(key))) {
      // A new array only when the query changed: the feed reloads on a new `filters`
      this._filters = this._source && agendaFilters(this._source, this._window);
    }
  }

  /** Reads the lists its filters name; again when one of them changes */
  async _loadSource(): Promise<void> {
    const load = ++this._sourceLoads;
    const { relays, within, kinds } = this;
    const onChange = () => {
      if (load === this._sourceLoads) void this._loadSource();
    };
    const query = { ...this._scope, within, kinds };
    const source = await resolveAgenda(query, { ...(relays ? { relays } : {}), onChange });
    if (load !== this._sourceLoads) return;
    this._owners = calendarOwners(this._scope);
    this._source = source;
  }

  /** A new array only with a new source: the feed draws again on one */
  _owners?: string[];

  _isListed = (event: SignedEvent): boolean => !!this._source && isInAgenda(event, this._source);

  /** Loads its events again, e.g. after one was published, or one was put on a list it names */
  async refresh(): Promise<void> {
    await this._loadSource(); // a new source is a new query: the feed loads
  }

  _move(from: string | undefined): void {
    this.from = from;
    this.dispatchEvent(
      new CustomEvent('str-calendar-agenda-change', {
        detail: { from, days: this.days, view: this.view },
        bubbles: true,
        composed: true,
      })
    );
  }

  /** The first day `steps` windows (or months) on */
  _shifted(steps: number): string {
    const window = this._window;
    return this.view === 'month'
      ? `${shiftMonth(monthOf(window.from, window.tzid), steps)}-01`
      : shiftWindow(window, steps);
  }

  _layout: FeedLayout = (threads, ctx, { loading }) => {
    if (!loading) this._shownWindow = this._window;
    return html`<str-calendar-days
  exportparts=${strExportParts}
      .threads=${threads}
      .ctx=${ctx}
      .window=${this._shownWindow ?? this._window}
      .month=${this.view === 'month'}
      .loading=${loading}
      .messages=${this._m}
      .eventHref=${this.eventHref}
      .itemSize=${this.itemHeight ? { height: this.itemHeight, width: this.itemWidth } : undefined}
    ></str-calendar-days>`;
  };

  _scopeChanged({ override, spamOff }: ScopeChangeDetail): void {
    this._override = override;
    this._spamOff = spamOff;
  }

  override render() {
    const m = this._m;
    const window = this._window;
    const filters = this._filters;
    const changed = (detail: ScopeChangeDetail) => this._scopeChanged(detail);
    return html`
      ${listLabel(this.label)}
      ${scopeBar(this, this._ownScope, ADDED_FILTERS, changed, this.filterMessages)}
      <nav class="agenda-nav str-toolbar" part="actions" aria-label=${m.navigation}>
        <button type="button" class="str-button str-small" part="button" @click=${() => this._move(this._shifted(-1))}>‹ ${m.previous}</button>
        <button type="button" class="str-button str-small" part="button" @click=${() => this._move(undefined)}>${m.today}</button>
        <button type="button" class="str-button str-small" part="button" @click=${() => this._move(this._shifted(1))}>${m.next} ›</button>
        <span class="agenda-range"
          >${this.view === 'month' ? formatMonth(monthOf(window.from, window.tzid)) : formatWindowRange(window)}</span
        >
        <span class="agenda-loading" role="status">${filters ? '' : m.loading}</span>
      </nav>
      ${
        !filters
          ? nothing
          : filters.length === 0
            ? html`<div class="empty str-empty">${m.empty}</div>`
            : html`<str-post-feed
  exportparts=${strExportParts}
                .filters=${filters}
                .relays=${this.relays}
                .manifestRelays=${this.manifestRelays}
                .manifest=${this.manifest}
                .envelope=${this.envelope}
                .layout=${this._layout}
                .itemFilter=${this._isListed}
                .trustedEditors=${this._owners}
                .spamFilter=${isChanged(this._override) && !this._spamOff}
                .editable=${this.editable}
                .commentsEnabled=${this.commentsEnabled}
                .reactionsEnabled=${this.reactionsEnabled}
              ></str-post-feed>`
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-calendar-agenda': NostrCalendarAgenda;
  }
}
