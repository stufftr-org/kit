/**
 * <str-venue-entity-create>: the wiki-entity picker's "+ Create" form for venue
 * pages (entity manifests whose fields come from OpenStreetMap). The user picks
 * an OSM place; its wiki page is created from OSM, or found and linked, by the
 * venue hub (syncVenueEntity), as when a review is published.
 * Dispatches `wiki-entity-created` with `{ dTag, pubkey, displayName }`.
 */

import type { ManifestReference } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { contractPublish } from '@stufftr/plugins/publish';
import type { PostField } from '@stufftr/plugins/types';
import { publishEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import type { CreatedEntity } from '@stufftr/wiki';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type NominatimResult, nominatimToVenue, searchNominatim, type VenueData } from '../core';
import { CREATE_VENUE_PAGE, createVenuePageAction } from '../venueActions';
import { renderOsmResults, VENUE_SEARCH_ID } from './inputParts';
import { venueInputStyles } from './inputStyles';
import {
  DEFAULT_VENUE_CREATE_MESSAGES,
  DEFAULT_VENUE_INPUT_MESSAGES,
  type VenueCreateMessages,
} from './venueMessages';
import './wikiPublish';

/** A venue field whose wiki page is the given manifest's type */
const venueField = (manifest: ManifestReference): PostField => ({
  id: 'venue',
  type: 'geo[]',
  uiPlugin: 'venue',
  input: { value: { schema: { maxItems: 1 } }, wikiEntity: manifest },
  mapTo: [{ kind: 30818, target: 'tag', tagName: 'g' }],
});

/** The page a linking `a` tag names: `30818:<pubkey>:<d-tag>` */
const createdFrom = (tags: string[][], venue: VenueData): CreatedEntity | undefined => {
  const match = tags.find((t) => t[0] === 'a')?.[1]?.match(/^30818:([^:]+):(.+)$/);
  return match
    ? {
        pubkey: match[1] as string,
        dTag: match[2] as string,
        // The place's own name, not OSM's full address ("U Fleků, Křemencova, …")
        displayName: venue.name?.split(',')[0]?.trim() || undefined,
      }
    : undefined;
};

@customElement('str-venue-entity-create')
export class StrVenueEntityCreate extends StrElement {
  static override styles = [...strStyles, venueInputStyles];

  @property({ attribute: false }) manifest?: NostrPostManifest;
  /** Where the manifest is published: the page links it */
  @property({ attribute: false }) reference?: string;
  /** The place, when it's known: nothing to search */
  @property({ attribute: false }) place?: VenueData;
  /** What the user typed in the picker */
  @property({ attribute: false }) query = '';
  @property({ attribute: false }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<VenueCreateMessages>;

  @state() private _results?: NominatimResult[];
  /** The results show; Escape hides them until the next search */
  @state() private _open = false;
  @state() private _venue?: VenueData;
  @state() private _busy = false;
  @state() private _error?: string;

  private get _m(): VenueCreateMessages {
    return { ...DEFAULT_VENUE_CREATE_MESSAGES, ...this.messages };
  }

  private get _field(): PostField {
    return venueField(this.reference ?? (this.manifest as NostrPostManifest));
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('place') && this.place) this._venue = this.place;
  }

  private async _search(): Promise<void> {
    this._busy = true;
    this._error = undefined;
    try {
      this._results = await searchNominatim(this.query, ['place']);
      this._open = true;
    } catch (err) {
      this._error = err instanceof Error ? err.message : String(err);
    } finally {
      this._busy = false;
    }
  }

  private async _create(): Promise<void> {
    if (!this._venue || !this.manifest) return;
    this._busy = true;
    this._error = undefined;
    try {
      const { syncVenueEntity } = await import('../wikiSync');
      // The user asked for the page: published within `create-venue-page`'s output contract
      const publish = contractPublish(
        createVenuePageAction.output,
        createVenuePageAction.label ?? CREATE_VENUE_PAGE,
        publishEvent
      );
      const tags = await syncVenueEntity(this._venue, this._field, {
        sync: true,
        publish,
        relays: this.relays,
      });
      const created = createdFrom(tags, this._venue);
      if (!created) throw new Error(this._m.nothingLinked);
      this.dispatchEvent(
        new CustomEvent<CreatedEntity>('wiki-entity-created', {
          detail: created,
          bubbles: true,
          composed: true,
        })
      );
    } catch (err) {
      this._error = err instanceof Error ? err.message : String(err);
    } finally {
      this._busy = false;
    }
  }

  override render() {
    const m = this._m;
    if (this._venue && this.manifest) {
      return html`
        <div class="venue-name">📍 ${this._venue.name}</div>
        <str-venue-wiki-publish
          .value=${this._venue}
          .field=${this._field}
          @str-value-changed=${(e: CustomEvent) => {
            this._venue = e.detail.value;
          }}
        ></str-venue-wiki-publish>
        ${this._error ? html`<div class="str-message str-error" part="error">${this._error}</div>` : nothing}
        <button class="str-button" part="button" type="button" ?disabled=${this._busy} @click=${() => this._create()}>
          ${this._busy ? m.creating : m.create}
        </button>
      `;
    }
    return html`
      <p>${m.intro}</p>
      <div class="search-row">
        <input
          class="search-input str-input" part="input"
          id=${VENUE_SEARCH_ID}
          type="text"
          placeholder=${m.searchPlaceholder}
          .value=${this.query}
          @input=${(e: InputEvent) => {
            this.query = (e.target as HTMLInputElement).value;
          }}
          @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && !e.defaultPrevented && this._search()}
        />
        <button class="str-button" part="button" type="button" ?disabled=${this._busy} @click=${() => this._search()}>
          ${this._busy ? m.searching : m.search}
        </button>
      </div>
      ${this._error ? html`<div class="str-message str-error" part="error">${this._error}</div>` : nothing}
      ${this._results?.length === 0 ? html`<div class="loading">${m.noResults}</div>` : nothing}
      ${renderOsmResults(this._results ?? [], ['place'], DEFAULT_VENUE_INPUT_MESSAGES, this._open, {
        onSelect: (r) => {
          this._venue = nominatimToVenue(r);
        },
        onClose: () => {
          this._open = false;
        },
      })}
    `;
  }

  override firstUpdated(): void {
    if (this.query.trim().length >= 3) void this._search();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-venue-entity-create': StrVenueEntityCreate;
  }
}
