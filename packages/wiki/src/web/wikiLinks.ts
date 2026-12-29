/**
 * <str-wiki-links> (`StrWikiLinks`, #698): a wiki page's links to other places, placed in its post
 * type's spec: its external pages (`i` tags of known kinds, `r` URLs, the post type's links), not
 * those its fields show already, and who its data comes from (`source` tags, e.g. "© OpenStreetMap
 * contributors"). Props: `address` (`/host/event/address`), `relays`. Parts: `links`, `sources`.
 */

import { urlKey, webUrl } from '@stufftr/core/helpers/url';
import { html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { entityLinks } from '../externalIds';
import { manifestLinks, shownUrls } from '../links';
import { wikiEventToManifestData } from '../nip54';
import { WikiPagePart } from './wikiPagePart';

@customElement('str-wiki-links')
export class StrWikiLinks extends WikiPagePart {
  override render() {
    const shown = this._page?.shown;
    if (!shown) return nothing;
    const manifest = this._found?.manifest;
    const data = manifest ? wikiEventToManifestData(shown, manifest) : {};
    const already = shownUrls(data);
    const links = [
      ...entityLinks(shown.tags),
      ...(manifest ? manifestLinks(manifest, shown.tags, data) : []),
    ].filter((link) => !already.has(urlKey(link.url)));
    const sources = shown.tags.filter((t) => t[0] === 'source' && t[1]);
    const m = this._m;
    return html`${
      links.length > 0
        ? html`<div class="wiki-links" part="links">
          <span class="wiki-links-label">${m.links}</span>
          ${links.map(
            (link) =>
              html`<a href=${link.url} target="_blank" rel="noopener">${m.externalLink(link.provider)}</a>`
          )}
        </div>`
        : nothing
    }${
      sources.length > 0
        ? html`<div class="wiki-sources" part="sources">
          ${sources.map((t) =>
            webUrl(t[2])
              ? html`<a href=${webUrl(t[2])} target="_blank" rel="noopener">${m.sourceAttribution(t[1] ?? '')}</a>`
              : html`<span>${m.sourceAttribution(t[1] ?? '')}</span>`
          )}
        </div>`
        : nothing
    }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-links': StrWikiLinks;
  }
}
