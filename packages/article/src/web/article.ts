/**
 * @stufftr/article - <str-article>
 *
 * One article by its address (`.address`, `30023:<pubkey>:<d-tag>`): web's <str-post-address>
 * with the article manifest, which loads the newest version and shows it (title, image,
 * summary, the formatted text, topics, publishing date). The kind view of 30023: a post linking
 * an article (`nostr:naddr…`) shows it like this. With `thread`, the article's own page: its
 * comments (NIP-22), reactions and update comments too. The fields' plugins (Markdown, image,
 * topics, date) load when the view needs them (web's plugin autoload).
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ARTICLE_MANIFEST } from '../articleManifest';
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
  /** Default ARTICLE_MANIFEST */
  @property({ attribute: false }) manifest: NostrPostManifest = ARTICLE_MANIFEST;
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
      .manifest=${this.manifest}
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
