/**
 * <str-wiki-infobox> (`StrWikiInfobox`, #698): a wiki page's infobox, placed in its post type's
 * spec around the fields it shows (its children): a box beside the article on wide screens, above
 * it on narrow ones, each field a row (label, value). While composing only its fields. Part: `infobox`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { drawingRender } from '@stufftr/web/posts-around';
import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { wikiPageStyles } from './wikiPageStyles';
import { drawnMode } from './wikiPostContext';

@customElement('str-wiki-infobox')
export class StrWikiInfobox extends StrElement {
  static override styles = [...strStyles, wikiPageStyles];

  override render() {
    // Composing: its fields' inputs need the whole width
    if (drawnMode(drawingRender(this)) !== 'view') return html`<slot></slot>`;
    return html`<aside class="wiki-infobox" part="infobox"><slot></slot></aside>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-infobox': StrWikiInfobox;
  }
}
