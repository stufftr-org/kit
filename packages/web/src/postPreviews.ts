/**
 * <str-post-previews>: a list's posts in boxes of one size (#801), each what fits of it in the
 * order its post type gives (`StrPost`'s `preview`); a press opens the post in full, with its
 * comments, in a dialog. A feed uses it as its layout (`previewLayout`, `StrFeed`'s `itemHeight`).
 * Parts: `card`, `media`, `dialog`.
 */

import type { FeedThread } from '@stufftr/posts';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { DEFAULT_FEED_MESSAGES } from './feedMessages';
import { feedStyle } from './feedStyle';
import { type FeedThreadContext, renderFeedThread } from './feedThread';
import './postPreview';
import { previewsStyles } from './postPreviewStyles';
import type { PreviewSize } from './previewLayout';

export type { PreviewSize } from './previewLayout';

@customElement('str-post-previews')
export class StrPostPreviews extends StrElement {
  static override styles = [...strStyles, feedStyle, previewsStyles];

  @property({ attribute: false }) threads: readonly FeedThread[] = [];
  @property({ attribute: false }) ctx?: FeedThreadContext;
  @property({ attribute: false }) size: PreviewSize = { height: 240 };
  @property({ type: Boolean }) loading = false;
  /**
   * When each is, by its event's id: said before its title, and its dates left out, e.g. the time
   * under an agenda's day heading
   */
  @property({ attribute: false }) times?: ReadonlyMap<string, string>;
  /** The post open in full, by its event's id */
  @state() _open?: string;

  _opened() {
    const thread = this.threads.find(({ root }) => root.id === this._open);
    if (!thread || !this.ctx) return nothing;
    return html`<str-dialog open backdrop-close exportparts="dialog" @close=${() => (this._open = undefined)}>
      ${renderFeedThread(thread, this.ctx)}
    </str-dialog>`;
  }

  override render() {
    const { ctx, threads } = this;
    if (!ctx) return nothing;
    if (threads.length === 0)
      return this.loading
        ? html`<div class="str-loading">${DEFAULT_FEED_MESSAGES.loading}</div>`
        : html`<div class="str-empty">${DEFAULT_FEED_MESSAGES.empty}</div>`;
    const { width, height } = this.size;
    // In rem: the boxes grow with the reader's font size, as the text in them does
    const sizes = `--item-height: ${height / 16}rem; --item-width: ${width ? `${width / 16}rem` : '100%'}`;
    return html`<div class="previews" role="list" style=${sizes}>
        ${repeat(
          threads,
          ({ root }) => root.id,
          ({ root, replies }) => html`<str-post-preview
            role="listitem"
            exportparts=${strExportParts}
            .event=${root}
            .comments=${replies}
            .ctx=${ctx}
            .time=${this.times?.get(root.id)}
            @str-open=${() => (this._open = root.id)}
          ></str-post-preview>`
        )}
      </div>
      ${this._opened()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-previews': StrPostPreviews;
  }
}
