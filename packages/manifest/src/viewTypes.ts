/**
 * @stufftr/manifest/viewTypes - How views show a manifest's events (#651): `view`, and
 * aggregations (`StrAggregate`). Also exported by `@stufftr/manifest/types`.
 */

import type { Rule } from './rules';

/** How views show a manifest's events */
export interface ManifestView {
  /**
   * `list` (default: each field a row with its label) or `cards` (text fields such as Markdown
   * first, without labels; the other plugin fields as one grid of cards, e.g. ways to pay)
   */
  layout?: 'list' | 'cards';
  /**
   * Field ids in the order views show them (e.g. the rating above the text); fields not listed
   * follow in manifest order
   */
  order?: string[];
}

/** The operations of aggregations: Vega-Lite's, computed the same way by any client */
export type AggregateOp = 'count' | 'sum' | 'mean' | 'median' | 'min' | 'max' | 'distinct';

/**
 * One aggregation (#557 item 15): data, not code. `{ op, field, as }` over the posts a list
 * shows; or a formula over other results (`{ as, formula }`, JSON Logic)
 */
export type Aggregation =
  | {
      op: AggregateOp;
      /** A field id of the listed posts' manifest (not for `count`) */
      field?: string;
      /**
       * Fields of several manifests, for `normalize`: each value scaled to 0–1 by its field's
       * range (its schema's `minimum`, `maximum`), weighted
       */
      fields?: { manifest: string; field: string; weight?: number }[];
      normalize?: boolean;
      /** One result per value of this field */
      groupBy?: string;
      /** The result's name, unique in the whole manifest: views, formulas, snapshots use it */
      as: string;
    }
  | {
      /** JSON Logic over other results by their `as`, and `constants` */
      formula: Rule;
      as: string;
    };
