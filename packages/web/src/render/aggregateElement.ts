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

import type { AggregateValue } from '@stufftr/manifest/aggregate';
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
  'authors',
  'kinds',
  'tags',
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
  @property({ attribute: false }) authors?: string | string[];
  @property({ type: Array }) kinds?: number[];
  @property({ type: Object }) tags?: Record<string, string | string[]>;
  @property({ type: Number }) maxEvents?: number;
  @property({ type: Boolean, attribute: 'hide-empty' }) hideEmpty = false;
  @property({ type: Array }) aggregate: Aggregation[] = [];
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages: Partial<AggregateMessages> = {};
  /** The numbers by `as`, after a load (what `str-aggregate-change` gives) */
  @property({ attribute: false }) result?: Record<string, unknown>;

  @state() _outcome?: AggregateOutcome;
  @state() _failed = false;
  _timer?: ReturnType<typeof setTimeout>;
  _loads = 0;

  get _m(): AggregateMessages {
    return { ...DEFAULT_AGGREGATE_MESSAGES, ...this.messages };
  }

  override disconnectedCallback(): void {
    clearTimeout(this._timer);
    super.disconnectedCallback();
  }

  override willUpdate(changed: PropertyValues): void {
    if (!SOURCE_KEYS.some((key) => changed.has(key))) return;
    clearTimeout(this._timer);
    // The first load at once; later ones when the source stops changing
    if (this._loads === 0) void this._load();
    else this._timer = setTimeout(() => void this._load(), AGGREGATE_DELAY);
  }

  get _source(): AggregateSource {
    const { postType, manifests, links, authors, kinds, tags, maxEvents, relays } = this;
    return { postType, manifests, links, authors, kinds, tags, maxEvents, relays };
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    if (this.aggregate.length === 0) return;
    try {
      const post: NostrPostManifest | undefined = this.postType
        ? (await loadManifestAt(this.postType, this.relays)).post
        : undefined;
      const outcome = await fetchAggregate(this.aggregate, this._source, post);
      if (load !== this._loads) return;
      this._outcome = outcome;
      this._failed = false;
      this.result = outcome.result;
      this.dispatchEvent(
        new CustomEvent('str-aggregate-change', { detail: { result: outcome.result } })
      );
    } catch {
      if (load === this._loads) this._failed = true;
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
