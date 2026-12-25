/**
 * <str-post-gallery>: a feed shown as the photos and videos of its posts (`StrGallery`, #696): the
 * same query, filters, paging and removable filters as <str-post-feed>, whose subclass it is, with
 * <str-media-gallery> (`@stufftr/plugin-media`) as its layout. The media field's code loads by its
 * stub (`loadField('media')`), so `web` doesn't import the plugin: a page needs
 * `@stufftr/plugin-media/stub` (or its `/web`) imported. `self`, an address or an event id (on an
 * entity page the viewed post, `/host/event`), puts that post's own media first, as format 2's
 * `self` sections did.
 */

import { loadField } from '@stufftr/plugins/fields';
import { targetFilters } from '@stufftr/posts';
import { fetchEvents } from '@stufftr/signer';
import { html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { NostrPostFeed } from './feed';
import type { FeedLayout } from './feedThread';
import type { SignedEvent } from './signer';

/** The newest of the events (an address's latest version) */
const newest = (events: SignedEvent[]): SignedEvent | undefined =>
  [...events].sort((a, b) => b.created_at - a.created_at)[0];

@customElement('str-post-gallery')
export class StrPostGallery extends NostrPostFeed {
  /** An address or event id: its own media first */
  @property() self?: string;
  @state() _self?: SignedEvent;
  _selfLoads = 0;

  constructor() {
    super();
    this.commentsEnabled = false;
    this.reactionsEnabled = false;
    this.layout = this._gallery;
  }

  override connectedCallback(): Promise<void> {
    void loadField('media').catch(() => undefined);
    return super.connectedCallback();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    super.willUpdate(changed);
    if (changed.has('self')) void this._loadSelf();
  }

  async _loadSelf(): Promise<void> {
    const load = ++this._selfLoads;
    const self = this.self;
    this._self = undefined;
    if (!self) return;
    const found = await fetchEvents(targetFilters([self]), this.relays, { waitForAll: true }).catch(
      () => []
    );
    if (load === this._selfLoads) this._self = newest(found as SignedEvent[]);
  }

  _gallery: FeedLayout = (threads) => {
    const own = this._self;
    const posts = threads.map((thread) => thread.root).filter((post) => post.id !== own?.id);
    return html`<str-media-gallery
      exportparts="dialog, button, media"
      .items=${own ? [own, ...posts] : posts}
    ></str-media-gallery>`;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-gallery': StrPostGallery;
  }
}
