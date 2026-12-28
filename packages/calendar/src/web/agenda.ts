/**
 * @stufftr/calendar - <str-calendar-agenda>
 *
 * NIP-52 calendar events of a date window under day headings, sorted by when they start, or a
 * month as a grid above its list (`view="month"`). Previous / Today / Next move the window.
 * The events come by their `D` day tags (narrowed by `authors` and `tagFilters`, e.g. an area
 * `#g` and a genre `#t`) or to what is around a place (`near`), or with `calendar` the events of one calendar by address.
 *
 * It is a <str-post-feed> with the agenda as its layout, so events keep their comments,
 * reactions and actions (RSVP, Add to calendar, .ics). Fires `str-calendar-agenda-change`
 * ({ from, days, view }) when the window moves.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import type { Envelope } from '@stufftr/manifest/envelope';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  type FetchFilter,
  needsResolving,
  type PeopleSource,
  parsePeople,
  resolvePeople,
} from '@stufftr/signer';
import { baseStyles, type FeedLayout, feedStyle } from '@stufftr/web';
import type { ScopeChangeDetail } from '@stufftr/web/list-filters';
import type { ListFiltersMessages } from '@stufftr/web/list-filters-messages';
import { effectiveScope, listLabel, scopeBar } from '@stufftr/web/list-scope-bar';
import '@stufftr/web';
import {
  isChanged,
  type ListScope,
  SCOPE_FILTERS,
  type ScopeOverride,
} from '@stufftr/manifest/listScope';
import { strExportParts } from '@stufftr/ui';
import { StrElement } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type AgendaWindow, formatWindowRange, shiftWindow } from '../agenda';
import { agendaFilters, isInArea } from '../agendaQuery';
import { CALENDAR_EVENT_MANIFEST } from '../calendarManifest';
import { fetchCalendarItems } from '../calendars';
import { agendaWindowFor, formatMonth, monthOf, shiftMonth } from '../month';
import './agendaDays';
import { type AgendaMessages, DEFAULT_AGENDA_MESSAGES } from './agendaMessages';
import { agendaStyles } from './agendaStyles';

/** Properties that change which events load */
const QUERY_PROPERTIES = [
  'from',
  'days',
  'view',
  'timeZone',
  'eventZones',
  'kinds',
  '_people',
  'addresses',
  'tagFilters',
  'linkFilters',
  'near',
  'radius',
  'nearName',
];

/** The calendar's maintainer, whose update comments apply to its events (`naddr1…` too) */
const calendarOwner = (calendar: string | undefined): string[] | undefined => {
  const pubkey = calendar ? parseAddress(calendar)?.pubkey : undefined;
  return pubkey ? [pubkey] : undefined;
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
  /** One calendar (`31924:<pubkey>:<d-tag>`): its events, by address */
  @property() calendar?: string;
  /** Given events by address (`31922:<pubkey>:<d-tag>`), e.g. the ones the user is going to */
  @property({ type: Array }) addresses?: string[];
  /** Default 31922 and 31923 */
  @property({ type: Array }) kinds?: number[];
  /** Pubkeys, or addresses of lists of people (`30000:…`): their union (#326) */
  @property({ converter: parsePeople }) authors?: PeopleSource;
  /** e.g. `{ '#g': ['u09t'], '#t': ['punk'] }` */
  @property({ type: Object }) tagFilters?: Record<string, string[]>;
  /** Only events around this place (a geohash, e.g. a city's), at most `radius` km away */
  @property() near?: string;
  /** Default 25 */
  @property({ type: Number }) radius?: number;
  /** The place's name: also events without coordinates that name it (a topic, their location) */
  @property({ attribute: 'near-name' }) nearName?: string;
  /** Alternatives, any of which an event matches: a list's links (#698) */
  @property({ attribute: false }) linkFilters?: Record<string, string[]>[];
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

  /** The pubkeys of `authors`, once its lists are loaded */
  @state() _people?: string[];
  _peopleLoads = 0;
  /** A calendar's event addresses, once loaded */
  @state() _calendarItems?: string[];
  @state() _filters?: FetchFilter[];

  /** The window the shown events were loaded for: kept while the next one loads */
  _shownWindow?: AgendaWindow;
  _calendarLoads = 0;

  get _m(): AgendaMessages {
    return { ...DEFAULT_AGENDA_MESSAGES, ...this.messages };
  }

  /** The props' scope, and the one loaded: with the reader's changes */
  get _ownScope(): ListScope {
    return { authors: this.authors, tagFilters: this.tagFilters, calendar: this.calendar };
  }

  get _scope(): ListScope {
    return effectiveScope(this, this._ownScope);
  }

  get _window(): AgendaWindow {
    const window = agendaWindowFor(this.from, this.days, this.timeZone, this.view);
    return this.eventZones ? { ...window, eventZones: true } : window;
  }

  override willUpdate(changed: Map<string, unknown>): void {
    const scoped = changed.has('_override');
    const { calendar } = this._scope;
    // Again when the relays change (a named relay connected after the reader's answer, #705 review)
    const relays = changed.has('relays') && changed.get('relays') !== undefined;
    if (changed.has('calendar') || scoped || relays) {
      this._calendarItems = undefined;
      if (calendar) void this._loadCalendar(calendar);
    }
    if (changed.has('authors') || scoped || relays) void this._loadPeople();
    const queryChanged = scoped || QUERY_PROPERTIES.some((key) => changed.has(key));
    if (
      queryChanged ||
      changed.has('authors') ||
      changed.has('_calendarItems') ||
      changed.has('calendar')
    ) {
      // A new array only when the query changed: the feed reloads on a new `filters`
      this._filters = this._query();
    }
  }

  /** What to ask for: nothing yet while a calendar or a list of people loads, [] for no one */
  _query(): FetchFilter[] | undefined {
    const { calendar, authors, tagFilters } = this._scope;
    const byPeople = !calendar && !!authors?.length;
    if (calendar ? !this._calendarItems : byPeople && !this._people) return undefined;
    if (byPeople && !this._people?.length) return [];
    return agendaFilters({
      window: this._window,
      kinds: this.kinds,
      authors: this._people,
      tagFilters: tagFilters as Record<string, string[]> | undefined,
      near: this.near,
      radius: this.radius,
      nearName: this.nearName,
      ...(this.linkFilters ? { linkFilters: this.linkFilters } : {}),
      calendarItems: calendar ? this._calendarItems : this.addresses,
    });
  }

  /** The lists' people; again when one of the lists changes */
  async _loadPeople(): Promise<void> {
    const load = ++this._peopleLoads;
    const { relays } = this;
    const { authors } = this._scope;
    const show = (people: string[] | undefined) => {
      if (load === this._peopleLoads) this._people = people;
    };
    if (!authors || !needsResolving(authors)) return show(authors as string[] | undefined);
    show(undefined);
    show(await resolvePeople(authors, { relays, onChange: show }));
  }

  async _loadCalendar(calendar: string): Promise<void> {
    const load = ++this._calendarLoads;
    const items = await fetchCalendarItems(calendar, { relays: this.relays }).catch(() => []);
    if (load === this._calendarLoads) this._calendarItems = items;
  }

  /** Loads its events again, e.g. after one was published */
  async refresh(): Promise<void> {
    await this.shadowRoot?.querySelector('str-post-feed')?.refresh();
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
      .threads=${this.near ? threads.filter(({ root }) => isInArea(root, this)) : threads}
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
    const { calendar } = this._scope;
    const changed = (detail: ScopeChangeDetail) => this._scopeChanged(detail);
    return html`
      ${listLabel(this.label)}
      ${scopeBar(this, this._ownScope, SCOPE_FILTERS, changed, this.filterMessages)}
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
                .trustedEditors=${calendarOwner(calendar)}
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
