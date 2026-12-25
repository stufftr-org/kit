/**
 * <str-venue-wiki-publish>: next to the publish button, the summary of the
 * `create-venue-page` action for a venue field with `input?.wikiEntity`: whether
 * the venue's wiki page will be created, updated or just linked, with the checkbox
 * to opt out (`str-action-choice`, `{ enabled }`; the composer remembers it). For a
 * new page it shows the slug (it can't be changed later) as an editable input
 * with its availability, plus suggested details when another venue has it, and
 * an optional Google Maps link for a venue from OpenStreetMap.
 */

import { debounced } from '@stufftr/core/helpers/debounced';
import {
  getManifest,
  type ManifestReference,
  resolveManifestRef,
} from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { type DTagAvailability, entityTypeAffixes, normalizeDTag } from '@stufftr/wiki';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { VenueData } from '../core';
import { googlePlaceIdForVenue } from '../googlePlaces';
import { type GoogleLinkProblem, googleLinkChange, lacksGoogleLink } from '../venueLinks';
import {
  canHaveVenuePage,
  OSM_COPYRIGHT_URL,
  slugBody,
  syncsVenuePage,
  venueDTag,
  venuePageKey,
  venuePageRequired,
  venueQualifierSuggestions,
  venueToEntityData,
} from '../wikiEntity';
import { DEFAULT_VENUE_WIKI_MESSAGES, type VenueWikiMessages } from './venueMessages';
import { wikiPublishStyles } from './wikiPublishStyles';

type Plan =
  | { kind: 'checking' | 'error' }
  | { kind: 'create'; data: Record<string, unknown> }
  | { kind: 'update' | 'none'; title: string };

@customElement('str-venue-wiki-publish')
export class StrVenueWikiPublish extends StrElement {
  static override styles = [...strStyles, wikiPublishStyles];

  /** The field's venues (`geo[]`; a single one is read as one): a panel per venue */
  @property({ attribute: false }) value: VenueData | VenueData[] | null = null;
  @property({ attribute: false }) field: PostField | null = null;
  /** The `create-venue-page` declaration's input (`required`, `default`) */
  @property({ attribute: false }) input: Record<string, unknown> = {};
  /** The author's choice (the composer remembers it); undefined: the default */
  @property({ attribute: false }) enabled?: boolean;
  /** Overrides for the user-facing text */
  @property({ attribute: false }) messages?: Partial<VenueWikiMessages>;

  @state() private _plan: Plan = { kind: 'checking' };
  @state() private _slug: DTagAvailability | 'checking' = 'checking';
  /** The Google Maps link as typed (the field stays while there's text: the venue then has it) */
  @state() private _link: { text: string; problem?: GoogleLinkProblem | 'looking' } = { text: '' };
  private _plannedKey = '';
  private _checkedDTag = '';
  private _planId = 0;
  private _slugId = 0;
  private _askSlugSoon = debounced(
    (dTag: string, slugId: number) => void this._askSlug(dTag, slugId),
    400
  );

  private get _m(): VenueWikiMessages {
    return { ...DEFAULT_VENUE_WIKI_MESSAGES, ...this.messages };
  }

  /** The venue, when the value is one (a list renders a panel per venue) */
  private get _venue(): VenueData | null {
    return Array.isArray(this.value) ? null : this.value;
  }

  private get _manifest(): NostrPostManifest | undefined {
    return getManifest(this.field?.input?.wikiEntity as ManifestReference | undefined);
  }

  private _resolvedRef?: unknown;

  /** Fetch a manifest given by its published address once; re-render when it arrives */
  private _resolveManifest(): void {
    const ref = this.field?.input?.wikiEntity as ManifestReference | undefined;
    if (!ref || ref === this._resolvedRef || this._manifest) return;
    this._resolvedRef = ref;
    void resolveManifestRef(ref).then((manifest) => {
      if (manifest) this.requestUpdate();
    });
  }

  private get _enabled(): boolean {
    // Only an exact place gets a venue wiki page
    const isPlace = !this._venue?.level || this._venue.level === 'place';
    return !!this._manifest && !!this._venue && isPlace && canHaveVenuePage(this._venue);
  }

  /** The new page's slug: as edited by the user, else generated from the template */
  private get _dTag(): string | undefined {
    const manifest = this._manifest;
    if (this._plan.kind !== 'create' || !manifest || !this._venue) return undefined;
    return venueDTag(manifest, this._plan.data, this._venue.wikiSlug);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._askSlugSoon.cancel();
  }

  override updated(): void {
    if (Array.isArray(this.value)) return;
    this._resolveManifest();
    const key = this._enabled && this._venue ? venuePageKey(this._venue) : '';
    if (key && key !== this._plannedKey) {
      this._plannedKey = key;
      void this._loadPlan();
    }
    const dTag = this._dTag;
    if (dTag && dTag !== this._checkedDTag) {
      this._checkedDTag = dTag;
      this._checkSlug(dTag);
    }
  }

  private async _loadPlan(): Promise<void> {
    const planId = ++this._planId;
    const venue = this._venue;
    const manifest = this._manifest;
    if (!venue || !manifest) return;
    this._plan = { kind: 'checking' };
    try {
      const { planVenueEntity } = await import('../wikiSync');
      const { action, osm } = await planVenueEntity(venue);
      if (planId !== this._planId) return;
      this._plan =
        action.kind === 'create'
          ? { kind: 'create', data: venueToEntityData(venue, osm, manifest) }
          : { kind: action.kind, title: action.base.tags.find((t) => t[0] === 'title')?.[1] ?? '' };
    } catch {
      if (planId === this._planId) this._plan = { kind: 'error' };
    }
  }

  /** Debounced: the user may be typing a detail */
  private _checkSlug(dTag: string): void {
    this._slug = 'checking';
    this._askSlugSoon(dTag, ++this._slugId);
  }

  private async _askSlug(dTag: string, slugId: number): Promise<void> {
    const { slugAvailability } = await import('../wikiSync');
    const { DEFAULT_WIKI_RELAYS } = await import('@stufftr/wiki');
    const status = await slugAvailability(dTag, DEFAULT_WIKI_RELAYS).catch(
      () => 'unknown' as const
    );
    if (slugId === this._slugId) this._slug = status;
  }

  private _emit(change: Partial<VenueData>): void {
    if (!this._venue) return;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: { ...this._venue, ...change } },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _planText(): string {
    const m = this._m;
    const plan = this._plan;
    if (plan.kind === 'create') return m.willCreate;
    if (plan.kind === 'update') return m.willUpdate(plan.title);
    if (plan.kind === 'none') return m.upToDate(plan.title);
    return plan.kind === 'error' ? m.checkFailed : m.checking;
  }

  /** The new page's slug, always editable (it can't be changed later) */
  private _renderSlug() {
    const dTag = this._dTag;
    const manifest = this._manifest;
    if (!dTag || !manifest || !this._venue) return nothing;
    const m = this._m;
    const affixes = entityTypeAffixes(manifest);
    const status = {
      checking: m.slugChecking,
      free: m.slugFree,
      taken: m.slugTaken,
      unknown: m.slugUnknown,
    }[this._slug];
    return html`
      <label class="slug ${this._slug}">
        ${m.slugLabel}
        <span class="slug-input">
          ${affixes.prefix ? html`<code>${affixes.prefix}</code>` : nothing}
          <input
            type="text"
            .value=${this._venue.wikiSlug ?? slugBody(dTag, affixes)}
            @input=${(e: InputEvent) => this._emit({ wikiSlug: (e.target as HTMLInputElement).value })}
          />
          ${affixes.suffix ? html`<code>${affixes.suffix}</code>` : nothing}
        </span>
        <span class="slug-status">${status}</span>
      </label>
      ${this._slug === 'taken' ? this._renderSuggestions(slugBody(dTag, affixes)) : nothing}
    `;
  }

  /** For a new page of a venue from OSM: its Google Maps link */
  private _renderGoogleLink() {
    if (!this._venue) return nothing;
    const { text, problem } = this._link;
    if (!text && (this._plan.kind !== 'create' || !lacksGoogleLink(this._venue))) return nothing;
    const m = this._m;
    const note =
      problem === 'short'
        ? m.googleShortLink
        : problem === 'looking'
          ? m.googleShortLooking
          : problem && m.googleLinkInvalid;
    return html`
      <label class="extra-link">
        ${m.googleLinkLabel}
        <input
          class="str-input"
          part="input"
          type="url"
          .value=${text}
          placeholder=${m.googleLinkPlaceholder}
          @input=${(e: InputEvent) => this._setLink((e.target as HTMLInputElement).value)}
        />
      </label>
      ${note ? html`<div class="link-note">${note}</div>` : nothing}
    `;
  }

  private _setLink(text: string): void {
    const result = googleLinkChange(text);
    this._link = { text, problem: 'problem' in result ? result.problem : undefined };
    if ('change' in result) this._emit({ ...result.change, googlePlaceId: undefined });
    else if (result.problem === 'short') void this._lookUpShortLink(text);
  }

  /** A short link: the venue's own place id on Google, with the app's key (`googlePlaceIdForVenue`) */
  private async _lookUpShortLink(text: string): Promise<void> {
    const venue = this._venue;
    if (!venue) return;
    this._link = { text, problem: 'looking' };
    const placeId = await googlePlaceIdForVenue(venue);
    if (this._link.text !== text) return; // changed since
    this._link = { text, problem: placeId ? undefined : 'short' };
    if (placeId) this._emit({ googleCid: undefined, googlePlaceId: placeId });
  }

  /** Only when another venue uses the slug: details to append to it */
  private _renderSuggestions(body: string) {
    if (!this._venue) return nothing;
    return html`
      <div class="qualifier">
        ${venueQualifierSuggestions(this._venue).map(
          (text) =>
            html`<button type="button" class="str-chip" part="chip" @click=${() => this._emit({ wikiSlug: `${body}-${normalizeDTag(text)}` })}>
              + ${text}
            </button>`
        )}
      </div>
    `;
  }

  /** The author's tick: the composer keeps it for this publish and remembers it */
  private _choose(enabled: boolean): void {
    this.dispatchEvent(
      new CustomEvent('str-action-choice', { detail: { enabled }, bubbles: true, composed: true })
    );
  }

  /** A panel per venue of a list; each one's changes (slug) go back into the list */
  private _renderList(venues: VenueData[]) {
    return venues.map(
      (venue, index) => html`<str-venue-wiki-publish
        .value=${venue}
        .field=${this.field}
        .input=${this.input}
        .enabled=${this.enabled}
        .messages=${this.messages}
        @str-value-changed=${(e: CustomEvent) => {
          e.stopPropagation();
          const value = venues.map((v, i) => (i === index ? e.detail.value : v));
          this.dispatchEvent(
            new CustomEvent('str-value-changed', {
              detail: { value },
              bubbles: true,
              composed: true,
            })
          );
        }}
      ></str-venue-wiki-publish>`
    );
  }

  override render() {
    if (Array.isArray(this.value)) return this._renderList(this.value);
    if (!this._enabled || !this._venue) return nothing;
    const m = this._m;
    // A required page has no opt-out: the plan below says what happens to it
    const required = !!this.field && venuePageRequired(this.field, this.input);
    const checked = !!this.field && syncsVenuePage(this.field, this.input, this.enabled);
    return html`
      <div class="wiki-publish str-card" part="card">
        ${
          required
            ? nothing
            : html`<label class="sync str-checkbox">
                <input
                  type="checkbox"
                  .checked=${checked}
                  @change=${(e: Event) => this._choose((e.target as HTMLInputElement).checked)}
                />
                ${m.syncLabel}
              </label>`
        }
        ${
          checked
            ? html`<p class="plan">${this._planText()}</p>
                ${this._renderSlug()}${this._renderGoogleLink()}`
            : nothing
        }
        <div class="attribution">
          <a href=${OSM_COPYRIGHT_URL} target="_blank" rel="noopener">${m.osmAttribution}</a>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-venue-wiki-publish': StrVenueWikiPublish;
  }
}
