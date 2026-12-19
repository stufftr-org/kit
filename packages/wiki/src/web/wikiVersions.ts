/**
 * <str-wiki-versions> (`StrWikiVersions`, #698): a wiki page's versions, placed in its post type's
 * spec: every author's version (who, when), and everything the shown one contains, collapsed
 * (infobox rows its post type doesn't read, all tags, the raw text), so nothing is hidden by the
 * post type's view. Props: `address` (`/host/event/address`), `relays`. Parts: `versions`, `data`.
 */

import { html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { STANDARD_WIKI_MANIFEST, unmappedTableRows } from '../nip54';
import { WikiPagePart } from './wikiPagePart';

@customElement('str-wiki-versions')
export class StrWikiVersions extends WikiPagePart {
  override render() {
    const page = this._page;
    if (!page?.shown) return nothing;
    const { shown, events } = page;
    const m = this._m;
    const unmapped = unmappedTableRows(shown, this._found?.manifest ?? STANDARD_WIKI_MANIFEST);
    return html`<details part="data">
        <summary>${m.allData}</summary>
        ${
          unmapped.length > 0
            ? html`<h4>${m.otherFields}</h4>
              <dl>${unmapped.map(([key, value]) => html`<dt>${key}</dt><dd>${value}</dd>`)}</dl>`
            : nothing
        }
        <h4>${m.tags}</h4>
        <ul>${shown.tags.map((t) => html`<li><code>${t[0]}</code> ${t.slice(1).join(', ')}</li>`)}</ul>
        <h4>${m.source}</h4>
        <pre>${shown.content}</pre>
      </details>
      <details part="versions">
        <summary>${m.allVersions(events.length)}</summary>
        ${events.map(
          (e) => html`<div class="wiki-contributor">
            <span>${e.pubkey.slice(0, 8)}…</span>
            <span>${new Date(e.created_at * 1000).toLocaleDateString()}</span>
          </div>`
        )}
      </details>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-versions': StrWikiVersions;
  }
}
