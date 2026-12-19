/**
 * "Publish at" of `StrPost`'s publish area (`schedule`, render/postOutbox): a date and time,
 * empty for now. Publishing itself is `@stufftr/posts`' (`publishPost`).
 */

import { html } from 'lit';
import type { PostMessages } from './render/postMessages';

/** When to publish (unix seconds; undefined: now), and what to call when it changes */
export interface SendAt {
  value?: number;
  onChange: (value: number | undefined) => void;
}

/** A unix time as a `datetime-local` value, in the user's time zone */
const localInput = (seconds: number): string => {
  const date = new Date(seconds * 1000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** "Publish at": a date and time, empty for now */
export const renderSendAt = (sendAt: SendAt, m: Pick<PostMessages, 'sendAt' | 'sendAtHint'>) =>
  html`<label class="send-at">
    ${m.sendAt}
    <input
      class="str-input"
      part="input"
      type="datetime-local"
      .value=${sendAt.value === undefined ? '' : localInput(sendAt.value)}
      @change=${(e: Event) => {
        const { value } = e.target as HTMLInputElement;
        sendAt.onChange(value ? Math.floor(new Date(value).getTime() / 1000) : undefined);
      }}
    />
    <span class="str-hint">${m.sendAtHint}</span>
  </label>`;
