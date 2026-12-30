/**
 * <str-post-pin>: pins a post to the app's menu (#963), in the dialog of a post's "⋯" menu: what
 * the menu calls it, and until when: until it is unpinned, for a week, or until the event it is
 * about is over. A post that is pinned can be unpinned here too. Parts: `input`, `button`,
 * `primary`, `message`.
 */

import type { SignedEvent } from '@stufftr/signer';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/choice-list';
import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { eventTarget } from '../viewActions';
import { pinMenu } from './pinMenus';
import { endOf, eventOf, textOf, titleOf, typeNameOf } from './pinnedEvent';
import { pinnedPost, postKey, withoutPin, withPin } from './pins';
import { DEFAULT_POST_PIN_MESSAGES, type PostPinMessages } from './postPinMessages';

const WEEK = 7 * 24 * 60 * 60;

type Stays = 'forever' | 'week' | 'event';

@customElement('str-post-pin')
export class StrPostPin extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-4);
      }
      .actions {
        display: flex;
        justify-content: flex-end;
      }
    `,
  ];

  @property({ attribute: false }) event?: SignedEvent;
  @property({ type: Array, attribute: false }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<PostPinMessages>;

  /** The name as the reader wrote it; unset: the suggested one */
  @state() _name?: string;
  @state() _suggested = '';
  @state() _stays: Stays = 'forever';
  /** The event it is about, while it isn't over */
  @state() _about?: { title: string; end: number };

  get _m(): PostPinMessages {
    return { ...DEFAULT_POST_PIN_MESSAGES, ...this.messages };
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('event') && this.event) void this._read(this.event);
  }

  /** Its own title, else its type and what it is about; what is known at once shows at once */
  async _read(post: SignedEvent): Promise<void> {
    const m = this._m;
    const title = titleOf(post);
    this._suggested = title || textOf(post) || m.post;
    const [event, type] = await Promise.all([
      eventOf(post, this.relays),
      title ? '' : typeNameOf(post, this.relays),
    ]);
    if (post !== this.event) return;
    const about = event ? titleOf(event) : '';
    const end = event && endOf(event);
    this._about = end && end > Date.now() / 1000 ? { title: about, end } : undefined;
    if (type) this._suggested = about ? m.about(type, about) : type;
  }

  _pin(post: string): void {
    const menu = pinMenu();
    const until = {
      forever: undefined,
      week: Math.floor(Date.now() / 1000) + WEEK,
      event: this._about?.end,
    }[this._stays];
    const label = this._name?.trim() || this._suggested;
    menu?.setPinned(
      withPin(menu.pinned, { post, label, ...(until === undefined ? {} : { until }) })
    );
    this.requestUpdate();
  }

  _unpin(post: string): void {
    const menu = pinMenu();
    menu?.setPinned(withoutPin(menu.pinned, postKey(post)));
    this.requestUpdate();
  }

  override render() {
    const post = this.event && eventTarget(this.event);
    if (!post) return nothing;
    const m = this._m;
    if (pinnedPost(pinMenu()?.pinned ?? [], post)) {
      return html`<div class="str-message" part="message" role="status">${m.pinned}</div>
        <div class="actions">
          <button type="button" class="str-button" part="button" @click=${() => this._unpin(post)}>
            ${m.unpin}
          </button>
        </div>`;
    }
    return html`<label class="str-field">
        <span class="str-label">${m.name}</span>
        <input
          class="str-input"
          part="input"
          .value=${this._name ?? this._suggested}
          @input=${(e: Event) => {
            this._name = (e.target as HTMLInputElement).value;
          }}
        />
      </label>
      <str-choice-list
        exportparts=${strExportParts}
        .label=${m.stays}
        .value=${this._stays}
        .options=${[
          { value: 'forever', label: m.forever },
          { value: 'week', label: m.week },
          ...(this._about ? [{ value: 'event', label: m.eventOver(this._about.title) }] : []),
        ]}
        @change=${(e: CustomEvent<Stays>) => {
          e.stopPropagation();
          this._stays = e.detail;
        }}
      ></str-choice-list>
      <div class="actions">
        <button
          type="button"
          class="str-button str-filled"
          part="primary"
          @click=${() => this._pin(post)}
        >
          ${m.pin}
        </button>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-pin': StrPostPin;
  }
}
