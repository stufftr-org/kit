/** A question's choices under its text: each a button with how many chose it */

import { html, nothing } from 'lit';
import { nameOf } from '../people';
import { answersTo, choose, type Question } from '../questions';
import type { TimelineEntry } from '../timeline';
import type { BodyContext } from './messageBody';

export const questionChoices = (
  question: Question,
  entry: TimelineEntry,
  { chat, answer }: Pick<BodyContext, 'chat' | 'answer'>
) =>
  html`<div class="choices">
    ${answersTo(question, entry.reactions).map(({ emoji, label, pubkeys }) => {
      const isMine = pubkeys.includes(chat.pubkey);
      return html`<button
        type="button"
        class="str-button ${isMine ? 'str-tonal' : 'str-outlined'}"
        part="button"
        aria-pressed=${isMine}
        title=${pubkeys.map((p) => nameOf(p, chat.nicknames())).join(', ')}
        ?disabled=${!answer}
        @click=${() => answer?.(choose(question, entry, chat.pubkey, emoji))}
      >
        <span>${emoji}</span><span class="answer">${label}</span>
        ${pubkeys.length > 0 ? html`<span>${pubkeys.length}</span>` : nothing}
      </button>`;
    })}
  </div>`;
