/**
 * <str-waiting-note>: beside a post's send button, where it can be sent later (`schedule`,
 * `uploadLater`): how many posts wait in the outbox and why (#467). Pressed, it shows the queue.
 * Empty while nothing waits. Internal: `StrPost` draws it.
 */

import { type WaitingPosts, watchWaitingPosts } from '@stufftr/local/browser';
import { DEFAULT_LOCAL_MESSAGES } from '@stufftr/local/web';
import { StrElement } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog-button';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { DEFAULT_WAITING_NOTE } from './waitingNoteMessages';

const isAny = ({ waiting, failed }: WaitingPosts): boolean =>
  failed > 0 || Object.keys(waiting).length > 0;

@customElement('str-waiting-note')
export class StrWaitingNote extends StrElement {
  /** The text of what waits (`PostMessages.waitingPosts`) */
  @property({ attribute: false }) text: (posts: WaitingPosts) => string = DEFAULT_WAITING_NOTE;

  @state() _posts?: WaitingPosts;
  /** The queue stays while it's open, also once all is sent */
  @state() _isOpen = false;
  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = watchWaitingPosts((posts) => {
      this._posts = posts;
    });
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  async _open(): Promise<void> {
    await import('@stufftr/local/web/local');
    this._isOpen = true;
  }

  override render() {
    const { _posts: posts } = this;
    if (!posts || !(this._isOpen || isAny(posts))) return nothing;
    return html`<str-dialog-button
      variant="text"
      label=${isAny(posts) ? this.text(posts) : ''}
      heading=${DEFAULT_LOCAL_MESSAGES.heading}
      exportparts="button, dialog, header"
      @str-open=${() => void this._open()}
      @close=${() => {
        this._isOpen = false;
      }}
    >
      ${this._isOpen ? html`<str-post-local no-edit .parts=${['outbox']}></str-post-local>` : nothing}
    </str-dialog-button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-waiting-note': StrWaitingNote;
  }
}
