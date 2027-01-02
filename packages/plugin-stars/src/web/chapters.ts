/**
 * @stufftr/plugin-stars - <str-chapter-ratings-view>
 *
 * The points of a review's chapters and their average: from the text while it is written (`.text`,
 * the `field-below` action), with why a chapter has none, or of a published review (`.value`).
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { type ChapterRatingsMessages, DEFAULT_CHAPTER_RATINGS_MESSAGES } from '../chapterMessages';
import {
  type ChapterPoints,
  chapterAverage,
  chaptersOf,
  pointsInText,
  type ReadChapter,
  ratedChapters,
  readChapters,
} from '../chapters';

@customElement('str-chapter-ratings-view')
export class StrChapterRatingsView extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      dl {
        display: grid;
        grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
        gap: 0.25rem 1rem;
        margin: 0;
        font-size: var(--str-text-md);
      }
      dt {
        color: var(--str-color-on-surface-variant);
        overflow-wrap: anywhere;
      }
      dd {
        margin: 0;
      }
      .average {
        font-weight: 600;
      }
    `,
  ];

  /** The points by chapter, of a published review */
  @property({ attribute: false }) value: ChapterPoints | null = null;
  @property({ attribute: false }) field: PostField | null = null;
  /** The text being written: its points are shown instead of `value` */
  @property({ attribute: false }) text?: string;
  /** Overrides for the user-facing text */
  @property({ attribute: false }) messages?: Partial<ChapterRatingsMessages>;

  _hint(m: ChapterRatingsMessages, { problem, chapter }: ReadChapter) {
    if (!problem) return nothing;
    const text = m[problem];
    return html`<span class="str-hint" part="hint">${typeof text === 'string' ? text : text(chapter.max)}</span>`;
  }

  override render() {
    const m = { ...DEFAULT_CHAPTER_RATINGS_MESSAGES, ...this.messages };
    const chapters = chaptersOf(this.field);
    const written = this.text === undefined ? undefined : readChapters(this.text, chapters);
    const value = this.text === undefined ? this.value : pointsInText(this.text, chapters);
    const rows: ReadChapter[] = written?.read ?? ratedChapters(value, this.field);
    const average = chapterAverage(value, this.field);
    if (rows.length === 0) return nothing;
    return html`<dl>
        ${rows.map(
          (row) => html`<dt>${row.chapter.label}</dt>
            <dd>${row.points === undefined ? nothing : `${row.points}/${row.chapter.max} `}${this._hint(m, row)}</dd>`
        )}
        ${
          average === undefined
            ? nothing
            : html`<dt class="average">${m.average}</dt><dd class="average">${Math.round(average * 100)} %</dd>`
        }
      </dl>
      ${written?.unknown.length ? html`<p class="str-hint" part="hint">${m.unknown(written.unknown)}</p>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chapter-ratings-view': StrChapterRatingsView;
  }
}
