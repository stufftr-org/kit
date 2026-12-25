/**
 * <str-map-place>: a place's card (`.item`, a `MapItem`): what is known of it, its links (its
 * website, OpenStreetMap, Google Maps with its id), its wiki page (`.page`), Google's card when
 * there is a key, and the Nostr posts about it when the app has a feed. With `place-type` its whole page
 * instead, when the app has `@stufftr/plugin-venue`. On <str-map> already.
 *
 * Fires `str-map-wiki`, `str-map-review` (with `reviews`) and `str-map-place-close`. Slots:
 * `actions` (more buttons), `reviews` (instead of the feed). Parts: `header`, `button`, `link`.
 */

import { icon, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/copy';
import { html, nothing, unsafeCSS } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ref } from 'lit/directives/ref.js';
import { fitGoogleCard } from '../browser/googleCard';
import { mapCss } from '../browser/mapCss';
import { mountPlaceMore, type PlaceMore, placeMoreKey } from '../browser/placeMore';
import { onMapConfigChange } from '../mapConfig';
import type { MapItem } from '../mapItem';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import { type PlaceDetails, placeDetails } from '../placeDetails';
import { mapEvent } from './mapEvents';

const renderFact = ({
  id,
  label,
  value,
  href,
}: PlaceDetails['facts'][number]) => html`<dt>${label}</dt>
  <dd>${href ? html`<a part="link" data-link=${id} href=${href} target=${id === 'phone' ? nothing : '_blank'} rel="noopener noreferrer">${value}</a>` : value}</dd>`;

const renderFacts = (facts: PlaceDetails['facts']) =>
  facts.length > 0 ? html`<dl part="facts">${facts.map(renderFact)}</dl>` : nothing;

@customElement('str-map-place')
export class StrMapPlace extends StrElement {
  static override styles = [...strStyles, unsafeCSS(mapCss)];

  @property({ attribute: false }) item?: MapItem;
  /** Its wiki page's address, `null` when it has none; unset: not looked for */
  @property({ attribute: false }) page?: string | null;
  /** Shows "Add a review" and the posts about the place */
  @property({ type: Boolean }) reviews = false;
  /** The post type of a place's page (its manifest's id or address): shows the whole page */
  @property({ attribute: 'place-type' }) placeType?: string;
  /** Shows Close */
  @property({ type: Boolean }) closable = false;
  @property({ attribute: false }) relays?: readonly string[];
  @property({ attribute: false }) messages?: Partial<MapMessages>;

  @state() _cardOpen = false;
  /** What is below the facts; `page`: instead of them */
  @state() _shown: PlaceMore = {};
  @query('.more') _more?: HTMLElement;
  /** The place it was drawn for */
  _moreFor = '';
  _stop?: () => void;

  get _m(): MapMessages {
    return { ...DEFAULT_MAP_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onMapConfigChange(() => this.requestUpdate());
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    const old = changed.get('item') as MapItem | undefined;
    if (changed.has('item') && old?.id !== this.item?.id) this._cardOpen = false;
  }

  override updated(): void {
    const { item, placeType, reviews, relays } = this;
    const options = { placeType, reviews, relays };
    const key = item ? placeMoreKey(item, options) : '';
    if (key === this._moreFor || !this._more) return;
    this._moreFor = key;
    this._shown = {};
    this._more.replaceChildren();
    if (!key || !item) return;
    const holder = document.createElement('div');
    this._more.append(holder);
    void mountPlaceMore(holder, item, options).then((shown) => {
      if (this._moreFor === key) this._shown = shown;
    });
  }

  _renderFacts(item: MapItem, details: PlaceDetails) {
    const m = this._m;
    return html`${details.photo ? html`<img src=${details.photo} alt=${item.name} loading="lazy" referrerpolicy="no-referrer" />` : nothing}
      ${details.summary ? html`<p class="muted">${details.summary}</p>` : nothing}
      ${renderFacts(details.facts)}
      ${item.description && !(this.reviews && item.events) ? html`<p>${item.description}</p>` : nothing}
      ${details.googleOnly ? html`<p class="str-message str-info">${m.googleOnly}</p>` : nothing}`;
  }

  _renderLinks(details: PlaceDetails) {
    return html`<div class="links">
        ${details.links.map(
          ({ id, label, href }) =>
            html`<a part="link" data-link=${id} href=${href}
              target="_blank" rel="noopener noreferrer">${label}</a>`
        )}
      </div>`;
  }

  _renderGoogle({ googleId, googleCard }: PlaceDetails) {
    const m = this._m;
    return html`${
      googleId
        ? html`<p class="muted">${m.googlePlaceId}: <code>${googleId}</code>
            <str-copy variant="text" .text=${googleId}></str-copy></p>`
        : nothing
    }${
      googleCard
        ? html`<details
            ?open=${this._cardOpen}
            @toggle=${(e: Event) => {
              this._cardOpen = (e.target as HTMLDetailsElement).open;
            }}
          >
            <summary>${m.googleCard}</summary>
            ${
              this._cardOpen
                ? html`<div class="google-card" ${ref(fitGoogleCard)}><iframe src=${googleCard} title=${m.googleCard} loading="lazy"
                    referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>`
                : nothing
            }
          </details>`
        : nothing
    }`;
  }

  _renderActions(item: MapItem) {
    const m = this._m;
    const { page } = this;
    // The page has its own
    const paged = this._shown.shows === 'page';
    return html`<div class="links">
      ${
        this.reviews && !paged
          ? html`<button class="str-button str-filled str-small" part="button primary"
              @click=${() => this.dispatchEvent(mapEvent('str-map-review', { item }))}>${m.addReview}</button>`
          : nothing
      }
      ${
        page === undefined || paged
          ? nothing
          : html`<button class="str-button str-small" part="button"
              @click=${() => this.dispatchEvent(mapEvent('str-map-wiki', { item, page }))}>${page ? m.wikiPage : m.addWikiPage}</button>`
      }
      <slot name="actions"></slot>
    </div>`;
  }

  override render() {
    const { item } = this;
    if (!item) return nothing;
    const m = this._m;
    const details = placeDetails(item, m);
    const paged = this._shown.shows === 'page';
    return html`<article class="str-place">
      <header part="header">
        ${paged ? this._renderLinks(details) : html`<h2>${item.name}</h2>`}
        ${
          this.closable
            ? html`<button class="str-icon-button" part="button" aria-label=${m.close} title=${m.close}
                @click=${() => this.dispatchEvent(new CustomEvent('str-map-place-close'))}>${icon('close')}</button>`
            : nothing
        }
      </header>
      ${paged ? renderFacts(details.facts.filter(({ id }) => this._shown.missing?.includes(id))) : this._renderFacts(item, details)}
      ${paged ? nothing : this._renderLinks(details)}
      ${this._renderGoogle(details)} ${this._renderActions(item)}
      ${this._shown.shows === 'posts' ? html`<h3>${m.reviews}</h3>` : nothing}
      <slot name="reviews"><div class="more"></div></slot>
    </article>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-map-place': StrMapPlace;
  }
}
