/**
 * <str-aggregate>: numbers over the posts of a source (`StrAggregate`, #696): `aggregate` lists
 * them (`count`, `mean`, … as `@stufftr/manifest/aggregate`), each shown by its `as`. It queries
 * relays itself for the source's posts, at most `maxEvents` (default 500; a count then shows as
 * "500+"), and waits for a bound filter to stop changing before it loads again. With `postType`,
 * values are read with that post type's `mapTo`. `hideEmpty`: nothing is shown when there's no
 * post to count. Fires `str-aggregate-change` (detail `{ result }`, the numbers by `as`) after
 * each load, which a spec writes to state (`"result": { "$bindState": "/stats" }`).
 * Parts: `container`, `message`, `error`.
 */

import { debounced } from '@stufftr/core/helpers/debounced';
import type { AggregateValue } from '@stufftr/manifest/aggregate';
import type { ListPlace, PostFilter } from '@stufftr/manifest/listFilters';
import type { Aggregation, NostrPostManifest } from '@stufftr/manifest/types';
import {
  type AggregateOutcome,
  type AggregateSource,
  fetchAggregate,
  maxEventsOf,
} from '@stufftr/render/aggregateSource';
import { loadManifestAt } from '@stufftr/render/byAddress';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type AggregateMessages, DEFAULT_AGGREGATE_MESSAGES } from './aggregateMessages';
import { aggregateStyles } from './aggregateStyles';

/** How long the source must stay the same before it loads (ms): a bound filter being typed */
export const AGGREGATE_DELAY = 400;

const SOURCE_KEYS = [
  'postType',
  'manifests',
  'links',
  'filters',
  'place',
  'kinds',
  'maxEvents',
  'relays',
  'aggregate',
];

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

@customElement('str-aggregate')
export class StrAggregate extends StrElement {
  static override styles = [...strStyles, aggregateStyles];

  /** The numbers' heading */
  @property() label?: string;
  @property() postType?: string;
  @property({ type: Array }) manifests?: string[];
  @property({ attribute: false }) links?: string | string[];
  /** Nostr filters, of which a post matches any (`PostFilter`) */
  @property({ type: Array }) filters?: readonly PostFilter[];
  @property({ type: Object }) place?: ListPlace;
  @property({ type: Array }) kinds?: number[];
  @property({ type: Number }) maxEvents?: number;
  @property({ type: Boolean, attribute: 'hide-empty' }) hideEmpty = false;
  @property({ type: Array }) aggregate: Aggregation[] = [];
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages: Partial<AggregateMessages> = {};
  /** The numbers by `as`, after a load (what `str-aggregate-change` gives) */
  @property({ attribute: false }) result?: Record<string, unknown>;

  @state() _outcome?: AggregateOutcome;
  @state() _failed = false;
  _loadSoon = debounced(() => void this._load(), AGGREGATE_DELAY);
  /** Loads begun (with an `aggregate`), and loads asked for: only the latest asked is shown */
  _loads = 0;
  _asked = 0;

  get _m(): AggregateMessages {
    return { ...DEFAULT_AGGREGATE_MESSAGES, ...this.messages };
  }

  override disconnectedCallback(): void {
    this._loadSoon.cancel();
    super.disconnectedCallback();
  }

  override willUpdate(changed: PropertyValues): void {
    if (!SOURCE_KEYS.some((key) => changed.has(key))) return;
    this._loadSoon.cancel();
    // The first load at once; later ones when the source stops changing
    if (this._loads === 0) void this._load();
    else this._loadSoon();
  }

  get _source(): AggregateSource {
    const { filters, place, postType, manifests, links, kinds, maxEvents, relays } = this;
    return { filters, place, postType, manifests, links, kinds, maxEvents, relays };
  }

  /** Counts again, e.g. after a post was published */
  refresh(): Promise<void> {
    return this._load();
  }

  async _load(): Promise<void> {
    // The source as it is now, so the post type and the filters asked for belong together; a
    // load without `aggregate` (not set yet) isn't one: the first real one still runs at once
    const source = this._source;
    const { aggregate, postType, relays } = this;
    const load = ++this._asked;
    if (aggregate.length === 0) return;
    this._loads += 1;
    try {
      const post: NostrPostManifest | undefined = postType
        ? (await loadManifestAt(postType, relays)).post
        : undefined;
      const outcome = await fetchAggregate(aggregate, source, post);
      if (load !== this._asked) return;
      this._outcome = outcome;
      this._failed = false;
      this.result = outcome.result;
      this.dispatchEvent(
        new CustomEvent('str-aggregate-change', { detail: { result: outcome.result } })
      );
    } catch {
      if (load === this._asked) this._failed = true;
    }
  }

  override updated(): void {
    this.hidden = this.hideEmpty && this._outcome?.count === 0;
  }

  _value(aggregation: Aggregation, value: AggregateValue) {
    const m = this._m;
    if (value === undefined) return m.none;
    if (typeof value === 'number') {
      const text = number.format(value);
      const isCount = 'op' in aggregation && aggregation.op === 'count';
      return isCount && this._outcome?.capped ? m.atLeast(text) : text;
    }
    return html`<ul>
      ${Object.entries(value).map(
        ([key, v]) => html`<li>${key}: ${v === undefined ? m.none : number.format(v)}</li>`
      )}
    </ul>`;
  }

  override render() {
    const m = this._m;
    if (this._failed) return html`<p class="str-message str-error" part="error">${m.failed}</p>`;
    const outcome = this._outcome;
    if (!outcome) return html`<p class="str-hint" role="status">${m.loading}</p>`;
    if (this.hideEmpty && outcome.count === 0) return nothing;
    return html`<div part="container">
      ${this.label ? html`<h3 class="str-title" part="title">${this.label}</h3>` : nothing}
      <dl>
        ${this.aggregate.map(
          (aggregation) => html`<dt>${m.label(aggregation.as)}</dt>
            <dd>${this._value(aggregation, outcome.result[aggregation.as])}</dd>`
        )}
      </dl>
      ${outcome.capped ? html`<p class="str-hint" part="message">${m.capped(maxEventsOf(this._source))}</p>` : nothing}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-aggregate': StrAggregate;
  }
}
