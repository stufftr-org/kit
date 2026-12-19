/**
 * The base of the wiki page's parts (#698): an element with `address` (a version's address, bound
 * to `/host/event/address` in the page's spec) and `relays`, which reads the page (`wikiPageAt`,
 * shared with the page's `StrPost`) and its post type, and redraws when they come.
 */

import { type EventManifest, fetchManifestForEvent } from '@stufftr/manifest/lookup';
import { getManifest } from '@stufftr/manifest/registered';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { property, state } from 'lit/decorators.js';
import { DEFAULT_WIKI_RELAYS } from '../nip54';
import { type WikiPage, wikiPageAt } from '../wikiPageAt';
import { DEFAULT_WIKI_PAGE_MESSAGES, type WikiPageMessages } from './wikiPageMessages';
import { wikiPageStyles } from './wikiPageStyles';

export class WikiPagePart extends StrElement {
  static override styles = [...strStyles, wikiPageStyles];

  /** The page: any version's address (`30818:<pubkey>:<d-tag>`), the entity by any author */
  @property() address?: string;
  @property({ type: Array }) relays?: string[];
  /** Overrides for the user-facing text (e.g. translations) */
  @property({ attribute: false }) messages?: Partial<WikiPageMessages>;

  /** The page once read; null: not found */
  @state() _page?: WikiPage | null;
  /** The post type the shown version was made with, once looked up */
  @state() _found?: EventManifest;
  _loads = 0;

  get _m(): WikiPageMessages {
    return { ...DEFAULT_WIKI_PAGE_MESSAGES, ...this.messages };
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('address') || changed.has('relays')) void this._load();
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    this._page = undefined;
    this._found = undefined;
    if (!this.address) return;
    const relays = this.relays ?? DEFAULT_WIKI_RELAYS;
    const page = await wikiPageAt(this.address, relays).catch(() => null);
    if (load !== this._loads) return;
    this._page = page?.shown ? page : null;
    const shown = page?.shown;
    if (!shown) return;
    const found = await fetchManifestForEvent(shown, {
      relays,
      registered: (id) => getManifest(id),
    }).catch(() => undefined);
    if (load === this._loads) this._found = found;
  }
}
