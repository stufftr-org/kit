/**
 * @stufftr/article - <str-article>
 *
 * One article by its address (`.address`, `30023:<pubkey>:<d-tag>`): web's <str-post-address>
 * with the articles' post type (registered for kind 30023, `ARTICLE_ENVELOPE`), which loads the newest version and shows it (title, image,
 * summary, the formatted text, topics, publishing date). The kind view of 30023: a post linking
 * an article (`nostr:naddr…`) shows it like this. With `thread`, the article's own page: its
 * comments (NIP-22), reactions and update comments too. The fields' plugins (Markdown, image,
 * topics, date) load when the view needs them (web's plugin autoload).
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { isArticleAddress } from '../articles';

@customElement('str-article')
export class NostrArticle extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
    `,
  ];

  @property() address = '';
  @property({ type: Array }) relays?: string[];
  /** `false`: its posts don't read their post types from the relays those name (`StrPost`'s) */
  @property({ attribute: false }) manifestRelays?: boolean;
  /**
   * Passed to `<str-post-address>`: the post type it is drawn with, or one as written, drawn when
   * the event names it (review 6472229869); else the type it names, or its kind's
   */
  @property({ attribute: 'post-type' }) postType?: string;
  @property({ attribute: false }) envelope?: Envelope;
  /** With its comments, reactions and update comments */
  @property({ type: Boolean }) thread = false;
  /** An Edit button: its author republishes the article, anyone else suggests changes */
  @property({ type: Boolean }) editable = false;

  override render() {
    if (!isArticleAddress(this.address)) return nothing;
    return html`<str-post-address
      exportparts=${strExportParts}
      .address=${this.address}
      .relays=${this.relays}
      .manifestRelays=${this.manifestRelays}
      .postType=${this.postType}
      .envelope=${this.envelope}
      .thread=${this.thread}
      .editable=${this.editable}
    ></str-post-address>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-article': NostrArticle;
  }
}
