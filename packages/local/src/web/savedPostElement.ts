/**
 * <str-saved-post>: saves a post (`event`) in the user's own private space, or takes it out
 * again (#943). Fires `str-action-done` after either. Shows nothing while the page has no own space
 * (`openOwnSpace`). Parts: `container`, `primary`, `button`, `error`.
 */

import type { SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { ownSpace, removeSavedPost, savedPost, savePost } from '../private/ownSpace';
import { onSpaceEventsChange } from '../private/spaces';
import { DEFAULT_SAVED_POST_MESSAGES, type SavedPostMessages } from './savedPostMessages';

@customElement('str-saved-post')
export class StrSavedPost extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      .saved {
        display: grid;
        justify-items: start;
        gap: var(--str-space-3);
      }
      .saved > * {
        margin: 0;
      }
    `,
  ];

  @property({ attribute: false }) event?: SignedEvent;
  @property({ attribute: false }) messages: Partial<SavedPostMessages> = {};

  @state() _isSaved = false;
  @state() _busy = false;
  @state() _problem = '';

  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onSpaceEventsChange(() => void this._look());
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('event')) void this._look();
  }

  async _look(): Promise<void> {
    const { event } = this;
    const saved = event && (await savedPost(event));
    if (event === this.event) this._isSaved = !!saved;
  }

  async _change(event: SignedEvent): Promise<void> {
    this._busy = true;
    this._problem = '';
    const done = await (this._isSaved ? removeSavedPost(event) : savePost(event));
    this._busy = false;
    if (!done.success) {
      this._problem = done.error.message;
      return;
    }
    await this._look();
    this.dispatchEvent(new CustomEvent('str-action-done', { bubbles: true, composed: true }));
  }

  override render() {
    const { event, _isSaved: isSaved } = this;
    if (!event || !ownSpace()) return nothing;
    const m = { ...DEFAULT_SAVED_POST_MESSAGES, ...this.messages };
    return html`<div class="saved" part="container">
      <p class="str-hint">${isSaved ? m.saved : m.hint}</p>
      ${
        this._problem
          ? html`<p class="str-message str-error" part="error" role="alert">
              ${m.failed(this._problem)}
            </p>`
          : nothing
      }
      <button
        type="button"
        class=${`str-button ${isSaved ? 'str-outlined' : 'str-filled'}`}
        part=${isSaved ? 'button' : 'primary'}
        ?disabled=${this._busy}
        @click=${() => void this._change(event)}
      >
        ${isSaved ? m.remove : m.save}
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-saved-post': StrSavedPost;
  }
}
