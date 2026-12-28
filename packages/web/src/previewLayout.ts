/** A feed's posts in boxes of one size (`<str-post-previews>`, #801) */

import { html } from 'lit';
import type { FeedLayout } from './feedThread';

export interface PreviewSize {
  /** In px at the default font size: boxes grow with the reader's */
  height: number;
  /** At least this wide, beside each other; without it one under another */
  width?: number;
}

/** The `layout` of a `<str-post-feed>` whose posts show as previews; load `./postPreviews` too */
export const previewLayout =
  (size: PreviewSize): FeedLayout =>
  (threads, ctx, { loading }) =>
    html`<str-post-previews
      .threads=${threads}
      .ctx=${ctx}
      .size=${size}
      .loading=${loading}
    ></str-post-previews>`;
