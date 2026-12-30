/**
 * <str-wiki-header> (`StrWikiHeader`, #698): a wiki page's heading, placed in its post type's spec:
 * its title, how many people wrote its versions (or who wrote the one shown), the controls plugins
 * add for its type (actions at `event-header`, e.g. Save to a list) and its "⋯" menu
 * (`<str-post-menu>` of `@stufftr/web`, which the app loads; without it no menu shows). In a card
 * of the page that has the menu, it leaves its own out: only the card's can edit the page (#1006).
 * Props: `address` (`/host/event/address`), `relays`, `hideMenu`. Parts: `header`, `title`, `badge`.
 */

import { isAiDraft } from '@stufftr/core/nostr/aiDraft';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { actionsFor } from '@stufftr/plugins/actions';
import type { SignedEvent } from '@stufftr/signer';
import { postsAround } from '@stufftr/web/posts-around';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { WIKI_KIND } from '../nip54';
import { countContributors } from '../resolver';
import { WikiPagePart } from './wikiPagePart';

/** `<str-post-card>`, as the header reads it */
type Card = Element & { event?: SignedEvent; hiddenParts: ReadonlySet<string> };

@customElement('str-wiki-header')
export class StrWikiHeader extends WikiPagePart {
  /** Leaves out the "⋯" menu */
  @property({ type: Boolean, attribute: 'hide-menu' }) hideMenu = false;

  /** Whether the card around it, of the same page, shows the page's menu */
  _cardHasMenu(shown: Pick<SignedEvent, 'kind' | 'pubkey' | 'tags'>): boolean {
    return postsAround<Card>(this, 'str-post-card').some(
      ({ event, hiddenParts }) =>
        event?.kind === shown.kind &&
        event.pubkey === shown.pubkey &&
        dTagOf(event) === dTagOf(shown) &&
        !hiddenParts.has('menu')
    );
  }

  _actions() {
    const shown = this._page?.shown;
    const dTag = shown ? dTagOf(shown) : undefined;
    const manifest = this._found?.manifest;
    if (!shown || !dTag || !manifest) return nothing;
    const target = `${WIKI_KIND}:${shown.pubkey}:${dTag}`;
    return actionsFor('event-header', manifest).flatMap((action) => {
      if (!action.tagName) return [];
      const tag = unsafeStatic(action.tagName);
      return staticHtml`<${tag} .target=${target} .manifest=${manifest}></${tag}>`;
    });
  }

  override render() {
    const page = this._page;
    if (page === undefined) return html`<p class="str-hint">${this._m.loading}</p>`;
    if (!page?.shown) return html`<p class="str-hint">${this._m.notFound}</p>`;
    const { shown, events } = page;
    const title = shown.tags.find((t) => t[0] === 'title')?.[1] ?? dTagOf(shown) ?? '';
    return html`<header class="wiki-header" part="header">
      <h2 part="title">${title}</h2>
      ${
        // A draft (`registerWikiDraft`) has no authors, and nothing to save or act on yet
        events.length > 0
          ? html`<span class="str-badge" part="badge">${this._m.contributors(countContributors(events))}</span>
              ${isAiDraft(shown) ? html`<span class="str-badge" part="badge">${this._m.aiDraft}</span>` : nothing}
              ${this._actions()}`
          : nothing
      }
      ${this.hideMenu || !shown.sig || this._cardHasMenu(shown) ? nothing : html`<str-post-menu .event=${shown} .manifest=${this._found?.manifest}></str-post-menu>`}
    </header>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-header': StrWikiHeader;
  }
}
