/**
 * <str-wiki-enhance> (#509): "Enhance with AI" in a wiki page's "⋯" menu, where the app has AI fill
 * (`@stufftr/ai/web`): the page to edit, with AI fill over it, in the menu's dialog. That looks at
 * other people's versions first, then an AI suggests what is missing or thin; the user checks the
 * form and publishes their own version, which the page then shows. Props: `event` (the shown
 * version, from the menu).
 */

import { linkAddressOf } from '@stufftr/core/nostr/address';
import type { SignedEvent } from '@stufftr/signer';
import { openComposerItem } from '@stufftr/web';
import { html, nothing } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { wikiEventToManifestData } from '../nip54';
import { forgetWikiPages } from '../wikiPageAt';
import { WikiPagePart } from './wikiPagePart';
import { type PostAround, postsAround } from './wikiPostContext';

/** The page's `StrPost`: the versions it shows */
type PagePost = PostAround & { events?: SignedEvent[]; shown?: SignedEvent; postType?: string };

@customElement('str-wiki-enhance')
export class StrWikiEnhance extends WikiPagePart {
  /** The version being enhanced */
  @property({ attribute: false }) event?: SignedEvent;

  @query('str-post') _post?: HTMLElement;
  /** AI fill was opened over the form */
  _isOpened = false;

  /** The `StrPost` showing the page: the outermost, which the app or `<str-wiki-page>` placed */
  get _shownIn(): PagePost | undefined {
    return postsAround(this).slice(-1)[0];
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('event')) this.address = this.event && linkAddressOf(this.event);
    super.willUpdate(changed);
  }

  override updated(): void {
    if (this._isOpened || !this._post) return;
    this._isOpened = true;
    void openComposerItem(this._post, 'ai-fill', { improve: true });
  }

  /** Published: the page around shows the new version, before the relays give it */
  _published(e: CustomEvent<{ events?: SignedEvent[] } | undefined>): void {
    e.stopPropagation();
    const [event] = e.detail?.events ?? [];
    const page = this._shownIn;
    const all = this._page?.events ?? [];
    const older = all.filter((other) => other.pubkey !== event?.pubkey) as SignedEvent[];
    // The menu closes its dialog
    this.dispatchEvent(new CustomEvent('str-action-done', { bubbles: true, composed: true }));
    forgetWikiPages();
    if (!event || !page) return;
    page.events = [event, ...older];
    page.shown = event;
  }

  override render() {
    const manifest = this._found?.manifest;
    const event = this._page?.shown;
    if (this._page === null) return html`<p class="str-hint">${this._m.notFound}</p>`;
    if (!event) return html`<p class="str-hint">${this._m.loading}</p>`;
    if (!manifest) return nothing;
    return html`<str-post
      mode="edit"
      .postType=${this._shownIn?.postType}
      .event=${event}
      .values=${wikiEventToManifestData(event, manifest)}
      @str-post-published=${this._published}
    ></str-post>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-enhance': StrWikiEnhance;
  }
}
