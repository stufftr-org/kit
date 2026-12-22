/** A post's "Publish with warnings?" dialog (#560): the fields' warnings, asked before publishing */

import '@stufftr/ui/web/confirm-dialog';
import { html, type TemplateResult } from 'lit';
import type { PostMessages } from './postMessages';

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
