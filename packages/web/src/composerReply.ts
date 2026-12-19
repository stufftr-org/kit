/** The reply context panel of `StrPost` and the composer (the logic is `@stufftr/posts`' replies) */

import type { ReplyTarget } from '@stufftr/posts';
import { html } from 'lit';
import { DEFAULT_REPLY_TARGET_MESSAGES, type ReplyTargetMessages } from './replyTargetMessages';

type TargetField = 'replyToEventId' | 'replyToPubkey' | 'rootEventId' | 'rootPubkey';
const FIELDS: readonly TargetField[] = [
  'replyToEventId',
  'replyToPubkey',
  'rootEventId',
  'rootPubkey',
];

export const renderReplyTargetPanel = ({
  target,
  readonly,
  onUpdate,
  messages: m = DEFAULT_REPLY_TARGET_MESSAGES,
}: {
  target: ReplyTarget;
  readonly: boolean;
  onUpdate: (field: TargetField, value: string) => void;
  messages?: ReplyTargetMessages;
}) => html`
  <div class="reply-target-panel str-card">
    <div class="reply-target-title str-label">${readonly ? m.title : m.titleEditable}</div>
    <div class="reply-target-grid">
      ${FIELDS.map(
        (field) => html`<label class="reply-target-field">
          <span>${m[field]}</span>
          <input
            class="str-input"
            part="input"
            type="text"
            .value=${target[field] ?? ''}
            ?readonly=${readonly}
            @input=${(e: Event) => onUpdate(field, (e.target as HTMLInputElement).value)}
            placeholder=${m[`${field}Hint`]}
          />
        </label>`
      )}
    </div>
  </div>
`;
