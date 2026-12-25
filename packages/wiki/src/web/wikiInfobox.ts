/**
 * <str-wiki-infobox> (`StrWikiInfobox`, #698): a wiki page's infobox, placed in its post type's
 * spec around the fields it shows (its children): a box beside the article on wide screens, above
 * it on narrow ones. Part: `infobox`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { wikiPageStyles } from './wikiPageStyles';

@customElement('str-wiki-infobox')
export class StrWikiInfobox extends StrElement {
  static override styles = [...strStyles, wikiPageStyles];

  override render() {
    return html`<aside class="wiki-infobox" part="infobox"><slot></slot></aside>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-infobox': StrWikiInfobox;
  }
}
