/**
 * <str-entity-list>: the element of `StrEntities` (#698), wiki pages of one type linking the
 * viewed page. A `<str-post-feed>` (of `@stufftr/web`, loaded by the app: the wiki can't depend
 * on it) with the list's own rule (`entityListMatches`) as its `itemFilter`, so it has the shared
 * list code: query, removable filters, heading. Takes the feed's properties and `kind`,
 * `dTagSuffix`, `roleField` (the `role` prop) and `links`.
 */

import { strExportParts } from '@stufftr/ui';
import { StrElement } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { entityListMatches } from '../entityList';

@customElement('str-entity-list')
export class StrEntityList extends StrElement {
  @property() label?: string;
  @property({ type: Number }) kind?: number;
  @property() dTagSuffix?: string;
  /** The `role` prop (an element's own `role` is ARIA's) */
  @property() roleField?: string;
  @property({ attribute: false }) links?: unknown;
  @property({ attribute: false }) filters?: unknown;
  @property({ attribute: false }) within?: unknown;
  @property({ attribute: false }) place?: unknown;
  @property({ type: Number }) limit?: number;
  @property({ type: Array }) relays?: string[];
  /** `false`: its posts don't read their post types from the relays those name (`StrPost`'s) */
  @property({ attribute: false }) manifestRelays?: boolean;
  @property({ attribute: false }) kinds?: number[];
  /** Post types as written, for pages that name them (`<str-post-feed .envelope>`) */
  @property({ attribute: false }) envelope?: unknown;
  @property({ type: Boolean }) filterBar = false;
  @property({ attribute: false }) lockFilters?: unknown;
  @property({ attribute: false }) hostLockFilters?: unknown;

  /** Loads its pages again, e.g. after one was published */
  async refresh(): Promise<void> {
    const feed = this.shadowRoot?.querySelector('str-post-feed') as {
      refresh?(): Promise<void>;
    } | null;
    await feed?.refresh?.();
  }

  override render() {
    const { kind, dTagSuffix, roleField: role, links } = this;
    const itemFilter = entityListMatches({
      ...(kind === undefined ? {} : { kind }),
      ...(dTagSuffix ? { dTagSuffix } : {}),
      ...(role ? { role } : {}),
      links,
    });
    return html`<str-post-feed
      exportparts=${strExportParts}
      .label=${this.label}
      .kinds=${this.kinds}
      .filters=${this.filters}
      .within=${this.within}
      .place=${this.place}
      .limit=${this.limit}
      .relays=${this.relays}
      .manifestRelays=${this.manifestRelays}
      .envelope=${this.envelope}
      .itemFilter=${itemFilter}
      .filterBar=${this.filterBar}
      .lockFilters=${this.lockFilters}
      .hostLockFilters=${this.hostLockFilters}
    ></str-post-feed>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-entity-list': StrEntityList;
  }
}
