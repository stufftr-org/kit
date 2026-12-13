/**
 * @stufftr/manifest/viewTypes - How views show a manifest's events (#651): `view`, its sections
 * and their aggregations. Also exported by `@stufftr/manifest/types`.
 */

import type { Rule } from './rules';
import type { NostrPostManifest } from './types';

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
  /**
   * What the page of an event made with this manifest lists besides the event itself (a wiki
   * page, a calendar event's page): posts referencing it, filtered and shown each its way, e.g.
   * a venue's reviews, photos and upcoming events, an artist's gigs (`<str-post-sections>`)
   */
  sections?: PostSection[];
}

/** The operations of aggregations: Vega-Lite's, computed the same way by any client */
export type AggregateOp = 'count' | 'sum' | 'mean' | 'median' | 'min' | 'max' | 'distinct';

/**
 * One aggregation (#557 item 15): data, not code. `{ op, field, as }` over the posts a section
 * lists; or a formula over other results (`{ as, formula }`, JSON Logic)
 */
export type Aggregation =
  | {
      op: AggregateOp;
      /** A field id of the section's `add.manifest` (not for `count`) */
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

/**
 * One section of a page (`view.sections`): which posts referencing the event it lists, how it
 * shows them, and an optional "Add". Merged by `id` when a manifest `extends` another.
 */
export interface PostSection {
  /** Unique key, also for `extends` (e.g. to translate the label) */
  id: string;
  /** Heading, e.g. "Reviews" */
  label: string;
  /**
   * How it shows: `list` (default: short texts, wiki pages opening on demand), `gallery`
   * (photos and videos, `@stufftr/plugin-media`), `agenda` (calendar events,
   * `@stufftr/calendar`), or another view a package registers (`registerView` with a `section` target)
   */
  view?: string;
  /**
   * Only these kinds; default any kind but reactions, deletions and other wiki pages (a beer's
   * label isn't a photo of its brewery)
   */
  kinds?: number[];
  /** Only posts made with these manifests (their ids, the `l` label), e.g. `venue-review-v1` */
  manifests?: string[];
  /** Only posts with these tag values, e.g. `{ t: ['punk'] }` */
  tags?: Record<string, string[]>;
  /** Also posts with one of the event's `i` links, e.g. gigs naming an artist's profiles */
  links?: boolean;
  /** The event itself counts too, e.g. a page's own photo in its gallery */
  self?: boolean;
  /** Addressable items of one type, by the end of their d-tag (e.g. wiki pages `-beer`) */
  dTagSuffix?: string;
  /** Wiki pages whose role row (this field id) links the page, e.g. beers brewed at a brewery */
  role?: string;
  /** Shown at first (default 20; galleries 12); "Show more" shows more */
  limit?: number;
  /** Numbers about its posts: how many, a rating's mean (`[{ op: 'mean', field, as }]`) */
  aggregate?: Aggregation[];
  /**
   * "Add": the composer of this manifest (its id, a published manifest's `30078:` address, or
   * the manifest), with `field` linking the event where the page knows how (wiki pages).
   * `also`: fields of the page's or event's own manifest whose linked pages "Add" offers to
   * link too (`a` tags), ticked with `checked`, e.g. a gig's venue and performers, so one
   * photo shows in the gig's, the venue's and an artist's gallery
   */
  add?: {
    manifest: string | NostrPostManifest;
    field?: string;
    also?: { field: string; checked?: boolean }[];
  };
}
