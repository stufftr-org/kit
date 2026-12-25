/**
 * "Publish at" of `StrPost`'s publish area (`schedule`, render/postOutbox): a date and time,
 * and its button that removes it. Publishing itself is `@stufftr/posts`' (`publishPost`).
 */

import { icon } from '@stufftr/ui/web';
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

/** "Publish at": a date and time, with a button that removes it (publish now again) */
export const renderSendAt = (
  sendAt: SendAt,
  m: Pick<PostMessages, 'sendAt' | 'sendAtHint' | 'clearSendAt'>
) =>
  html`<div class="send-at">
    <label for="send-at">${m.sendAt}</label>
    <input
      id="send-at"
      class="str-input"
      part="input"
      type="datetime-local"
      .value=${sendAt.value === undefined ? '' : localInput(sendAt.value)}
      @change=${(e: Event) => {
        const { value } = e.target as HTMLInputElement;
        sendAt.onChange(value ? Math.floor(new Date(value).getTime() / 1000) : undefined);
      }}
    />
    <button
      type="button"
      class="str-icon-button"
      part="button"
      aria-label=${m.clearSendAt}
      title=${m.clearSendAt}
      @click=${() => sendAt.onChange(undefined)}
    >
      ${icon('close')}
    </button>
    <span class="str-hint">${m.sendAtHint}</span>
  </div>`;
