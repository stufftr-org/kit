/**
 * What a post says above Publish (#560): what Publish will do (`publishNote`, from the posts
 * around it), what it would publish that the NIPs don't define, and the "Publish with warnings?"
 * dialog, the fields' warnings asked before publishing
 */

import type { EventStandardsIssue } from '@stufftr/manifest/standardsCheck';
import '@stufftr/ui/web/confirm-dialog';
import { html, nothing, type TemplateResult } from 'lit';
import type { PostMessages } from './postMessages';
import { postsAround, showsStandards } from './postsAround';

/** The note and the standards warnings above a post's Publish */
export const renderPublishNotes = (
  post: Element & {
    standardsWarnings: readonly EventStandardsIssue[];
    _m: PostMessages;
  }
): TemplateResult => {
  const note = postsAround<Element & { publishNote?: string }>(post).find(
    (around) => around.publishNote
  )?.publishNote;
  // Only where the post type's writer sees them (`standards`, here or on the post around it)
  const warnings = showsStandards(post) ? post.standardsWarnings : [];
  return html`${note ? html`<p class="str-hint" part="hint">${note}</p>` : nothing}
    ${
      warnings.length > 0
        ? html`<ul class="str-message str-warning" part="message">
          ${warnings.map((issue) => html`<li>${post._m.notStandard(issue)}</li>`)}
        </ul>`
        : nothing
    }`;
};

/** What the dialog needs of its `StrPost` */
export interface WarnedPost {
  _askingWarnings: boolean;
  _m: PostMessages;
  _found(kind: 'errors' | 'warnings'): string[];
  _submit(force?: boolean): void;
}

export const renderWarningsDialog = (post: WarnedPost): TemplateResult => html`<str-confirm-dialog
  .open=${post._askingWarnings}
  heading=${post._m.warningsHeading}
  message=${post._m.warningsMessage(post._found('warnings'))}
  confirm-label=${post._m.publishAnyway}
  @str-confirm=${() => post._submit(true)}
  @str-cancel=${() => {
    post._askingWarnings = false;
  }}
></str-confirm-dialog>`;
