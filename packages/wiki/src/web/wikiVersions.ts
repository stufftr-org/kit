/**
 * <str-wiki-versions> (`StrWikiVersions`, #698): a wiki page's versions, placed in its post type's
 * spec: every author's version (who, when), and everything the shown one contains, collapsed
 * (infobox rows its post type doesn't read and all tags, in `<str-event-data>`; the raw text), so nothing is hidden by the
 * post type's view. In edit mode (Q20 on #698) each version can be the one the edit starts from:
 * the `StrPost` being edited gets it as its `event`. Props: `address` (`/host/event/address`),
 * `relays`. Parts: `versions`, `data`, `button`.
 */

import { html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import '@stufftr/ui/web/event-data';
import { drawingRender } from '@stufftr/web/posts-around';
import { STANDARD_WIKI_MANIFEST, unmappedTableRows } from '../nip54';
import type { WikiEvent } from '../resolver';
import { WikiPagePart } from './wikiPagePart';
import { drawnMode, postsAround } from './wikiPostContext';

@customElement('str-wiki-versions')
export class StrWikiVersions extends WikiPagePart {
  /** The edit starts from this version: the post being edited gets it */
  _editFrom(event: WikiEvent): void {
    const edited = postsAround(this).find((post) => post.event !== undefined);
    if (!edited) return;
    // The version's values, not the ones the app started with (review 6471350205)
    edited.values = undefined;
    edited.event = event;
  }

  _editButton(event: WikiEvent) {
    if (drawnMode(drawingRender(this)) !== 'edit') return nothing;
    return html`<button type="button" class="str-button str-small" part="button" @click=${() =>
      this._editFrom(event)}>${this._m.editFromVersion}</button>`;
  }

  override render() {
    const page = this._page;
    // Not a draft (`registerWikiDraft`): it has none
    if (!page?.shown || page.events.length === 0) return nothing;
    const { shown, events } = page;
    const m = this._m;
    const unmapped = unmappedTableRows(shown, this._found?.manifest ?? STANDARD_WIKI_MANIFEST);
    return html`<details part="data">
        <summary>${m.allData}</summary>
        ${unmapped.length > 0 ? html`<h4>${m.otherFields}</h4>` : nothing}
        <str-event-data
          exportparts="button"
          .facts=${unmapped.map(([label, value]) => ({ label, value }))}
          .tags=${shown.tags}
          .messages=${{ tags: m.tags }}
        ></str-event-data>
        <h4>${m.source}</h4>
        <pre class="str-code">${shown.content}</pre>
      </details>
      <details part="versions">
        <summary>${m.allVersions(events.length)}</summary>
        ${events.map(
          (e) => html`<div class="wiki-contributor">
            <span>${e.pubkey.slice(0, 8)}…</span>
            <span>${new Date(e.created_at * 1000).toLocaleDateString()}</span>
            ${this._editButton(e)}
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
