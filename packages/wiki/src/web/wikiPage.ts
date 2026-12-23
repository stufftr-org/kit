/**
 * <str-wiki-page> (`str-wiki-page`, #698): a wiki page by `address` (any version's,
 * `30818:<pubkey>:<d-tag>`) or `entityId` (its d-tag, by any author), drawn by `StrPost` in view
 * mode with every author's version and the resolver's pick (`wikiPageAt`, `wikiPageOf`). Its post
 * type is `postType` when given, else the one the shown version names, else the standard wiki
 * type. It is
 * the kind view of 30818, so posts linking a page (`nostr:naddr…`) show it. Needs `@stufftr/web/render`
 * (`<str-post>`). Parts: `message`, and the post's own (forwarded).
 */

import { DEFAULT_RELAYS } from '@stufftr/signer';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/web/render';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { DEFAULT_WIKI_RELAYS } from '../nip54';
import { type WikiPage, wikiPageAt, wikiPageOf } from '../wikiPageAt';
import { DEFAULT_WIKI_PAGE_MESSAGES, type WikiPageMessages } from './wikiPageMessages';

/**
 * Where a page's post type and linked lists are looked up without relays given: the wiki relays
 * with the usual ones, so a post type stored only on one of those is still found (#705 review)
 */
const WIKI_AND_DEFAULT_RELAYS = [...new Set([...DEFAULT_WIKI_RELAYS, ...DEFAULT_RELAYS])];

@customElement('str-wiki-page')
export class StrWikiPage extends StrElement {
  static override styles = [...strStyles];

  /** Any version's address */
  @property() address?: string;
  /** The page's d-tag, by any author (when there's no `address`) */
  @property({ attribute: 'entity-id' }) entityId?: string;
  /** The post type when the shown version names none (an id or a manifest's address) */
  @property({ attribute: 'post-type' }) postType?: string;
  @property({ type: Array }) relays?: string[];
  /** `false`: its posts don't read their post types from the relays those name (`StrPost`'s) */
  @property({ attribute: false }) manifestRelays?: boolean;
  /** Overrides for the user-facing text (e.g. translations) */
  @property({ attribute: false }) messages?: Partial<WikiPageMessages>;

  /** The page once read; null: not found */
  @state() _page?: WikiPage | null;
  _loads = 0;

  get _m(): WikiPageMessages {
    return { ...DEFAULT_WIKI_PAGE_MESSAGES, ...this.messages };
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('address') || changed.has('entityId') || changed.has('relays'))
      void this._load();
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    this._page = undefined;
    const relays = this.relays ?? DEFAULT_WIKI_RELAYS;
    const reading = this.address
      ? wikiPageAt(this.address, relays)
      : this.entityId
        ? wikiPageOf(this.entityId, relays)
        : undefined;
    const page = reading ? await reading.catch(() => null) : null;
    if (load === this._loads) this._page = page?.shown ? page : null;
  }

  override render() {
    // Nothing to load: nothing to say
    if (!this.address && !this.entityId) return nothing;
    const page = this._page;
    if (!page?.shown)
      return html`<p class="str-message" part="message">${
        page === undefined ? this._m.loading : this._m.notFound
      }</p>`;
    return html`<str-post
      mode="view"
      exportparts=${strExportParts}
      .postType=${this.postType}
      .events=${page.events}
      .shown=${page.shown}
      .relays=${this.relays ?? WIKI_AND_DEFAULT_RELAYS}
      .manifestRelays=${this.manifestRelays}
    ></str-post>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-page': StrWikiPage;
  }
}
