/**
 * <str-chat-join-request>: a request to join a group (#803), in the private chat it came to: the
 * message (its content), with Add and Decline for who got it. After Add it offers to follow the
 * person and to put them on the page's public list; both are public, so neither is ticked.
 * Parts: `button`, `input`, `error`.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { addPersonToList } from '@stufftr/plugin-profile';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/tick-list';
import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { acceptJoin, canAnswer, groupsToAddTo, isAccepted, joinRequestOf } from '../joinRequests';
import { conversationName, nameOf } from '../people';
import type { ChatMessage, Conversation, Result } from '../types';

const PEOPLE_LIST_KIND = 30000;
type Extra = 'follow' | 'list';

@customElement('str-chat-join-request')
export class StrChatJoinRequest extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        color: inherit;
      }
      .answer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--str-space-2);
        margin-top: var(--str-space-2);
      }
      str-tick-list {
        flex-basis: 100%;
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property({ attribute: false }) conversation?: Conversation;
  @property({ attribute: false }) message?: ChatMessage;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _groups?: Conversation[];
  @state() _picked = '';
  @state() _declined = false;
  /** Added here just now: the two questions are open */
  @state() _asks = false;
  @state() _ticked: ReadonlySet<Extra> = new Set();
  @state() _saved = false;
  @state() _busy = false;
  @state() _error = '';
  _stop?: () => void;

  override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has('chat')) return;
    this._stop?.();
    this._stop = this.chat?.subscribe(() => void this._read());
    void this._read();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop?.();
    this._stop = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Moved in the page: it follows the chat again
    if (this.hasUpdated) this.requestUpdate('chat', undefined);
  }

  get _canAnswer(): boolean {
    const { chat, conversation, message } = this;
    return !!chat && !!conversation && !!message && canAnswer(chat, conversation, message);
  }

  async _read(): Promise<void> {
    const { chat, message } = this;
    if (!chat || !message || !this._canAnswer) return;
    const [groups, settings] = await Promise.all([
      groupsToAddTo(chat),
      chat.settings(message.conversation),
    ]);
    this._groups = groups;
    this._declined = settings.declinedRequests?.includes(message.id) ?? false;
  }

  /** The one picked, else the one called as in the request, else the first */
  get _group(): Conversation | undefined {
    const name = this.message && joinRequestOf(this.message)?.group.toLowerCase();
    const groups = this._groups ?? [];
    return (
      groups.find((g) => g.id === this._picked) ??
      groups.find((g) => g.title?.trim().toLowerCase() === name) ??
      groups[0]
    );
  }

  /** The user's own list the page names; what others name is none of the user's */
  get _list(): string | undefined {
    const at = parseAddress((this.message && joinRequestOf(this.message)?.list) ?? '');
    const isOwn = at?.kind === PEOPLE_LIST_KIND && at.pubkey === this.chat?.pubkey;
    return isOwn && at.d ? at.d : undefined;
  }

  _nameOf = (group: Conversation): string =>
    conversationName(group, this.chat?.pubkey ?? '', this.messages.noteToSelf);

  async _run(work: () => Promise<Result<unknown>>): Promise<boolean> {
    if (this._busy) return false;
    this._busy = true;
    const done = await work();
    this._busy = false;
    this._error = done.success ? '' : this.messages.failed(done.error.message);
    return done.success;
  }

  async _add(group: Conversation): Promise<void> {
    const { chat, message, messages: m } = this;
    if (!chat || !message) return;
    const text = m.addedYou(this._nameOf(group));
    this._asks = await this._run(() => acceptJoin(chat, message, group.id, text));
  }

  async _decline(on: boolean): Promise<void> {
    const { chat, message } = this;
    if (!chat || !message) return;
    const { declinedRequests = [] } = await chat.settings(message.conversation);
    const others = declinedRequests.filter((id) => id !== message.id);
    await chat.configure(message.conversation, {
      declinedRequests: on ? [...others, message.id] : others,
    });
    this._declined = on;
  }

  _tick(id: Extra, checked: boolean): void {
    const others = [...this._ticked].filter((other) => other !== id);
    this._ticked = new Set(checked ? [...others, id] : others);
  }

  async _saveExtras(): Promise<void> {
    const person = this.message?.pubkey;
    const list = this._list;
    if (!person) return;
    this._saved = await this._run(async () => {
      if (this._ticked.has('follow')) {
        const followed = await addPersonToList(person, { kind: 3 });
        if (!followed.success) return followed;
      }
      return this._ticked.has('list') && list
        ? addPersonToList(person, { kind: PEOPLE_LIST_KIND, d: list })
        : { success: true, data: undefined };
    });
  }

  override render() {
    return html`<slot></slot>
      ${this._canAnswer && this._groups ? this._answer() : nothing}
      ${
        this._error
          ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>`
          : nothing
      }`;
  }

  _answer(): TemplateResult {
    const { chat, message, messages: m } = this;
    if (!chat || !message) return html``;
    if (this._asks || isAccepted(chat, message)) return this._added(nameOf(message.pubkey));
    if (this._declined)
      return html`<div class="answer">
        <span role="status">${m.declined}</span>
        ${this._button(m.declineUndo, 'str-text', () => this._decline(false))}
      </div>`;
    const group = this._group;
    const isIn = group?.members.includes(message.pubkey);
    return html`<div class="answer">
      ${group ? this._choice(group) : html`<span>${m.noGroupToAdd}</span>`}
      ${
        group && isIn
          ? html`<span>${m.alreadyIn(this._nameOf(group))}</span>`
          : group
            ? this._button(m.addTo(this._nameOf(group)), 'str-filled', () => this._add(group))
            : nothing
      }
      ${isIn ? nothing : this._button(m.decline, 'str-text', () => this._decline(true))}
    </div>`;
  }

  /** Which group, when there are several */
  _choice(group: Conversation): TemplateResult | typeof nothing {
    const groups = this._groups ?? [];
    if (groups.length < 2) return nothing;
    return html`<select
      class="str-input"
      part="input"
      aria-label=${this.messages.addToWhich}
      ?disabled=${this._busy}
      @change=${(e: Event) => {
        this._picked = (e.target as HTMLSelectElement).value;
      }}
    >
      ${groups.map(
        (g) =>
          html`<option value=${g.id} ?selected=${g.id === group.id}>${this._nameOf(g)}</option>`
      )}
    </select>`;
  }

  _added(name: string): TemplateResult {
    const m = this.messages;
    const list = this._list;
    const ask = (id: Extra, label: string) => ({ id, label, checked: this._ticked.has(id) });
    return html`<div class="answer">
      <span role="status">${this._saved ? m.tickedSaved : m.youAdded(name)}</span>
      ${
        this._asks && !this._saved
          ? html`<str-tick-list
                exportparts="input"
                .label=${m.afterAdding}
                .items=${[
                  ask('follow', m.followThem(name)),
                  ...(list ? [ask('list', m.putOnList(name, list.replace(/^stufftr:/, '')))] : []),
                ]}
                @change=${(e: CustomEvent<{ id: Extra; checked: boolean }>) =>
                  this._tick(e.detail.id, e.detail.checked)}
              ></str-tick-list>
              ${
                this._ticked.size > 0
                  ? this._button(m.saveTicked, 'str-tonal', () => this._saveExtras())
                  : nothing
              }`
          : nothing
      }
    </div>`;
  }

  _button(label: string, look: string, run: () => Promise<void>): TemplateResult {
    return html`<button
      type="button"
      class="str-button str-small ${look}"
      part="button"
      ?disabled=${this._busy}
      @click=${() => void run()}
    >
      ${label}
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-join-request': StrChatJoinRequest;
  }
}
