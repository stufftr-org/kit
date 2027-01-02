/**
 * <str-chat-new>: the "New chat" button with its dialogs: with people, a channel, a community or an
 * invite link. Part of `<str-chat-list>`, also for an app's own menu. Fires `chat-select` with the
 * chat started or opened, and `chat-starting` (detail: whether one is being started, while the
 * dialog is out of the way of the signer's questions).
 * `show(person?)` opens it; `openLink(link)` shows where an invite link leads, to join there.
 * With `invites` it opens the link the page was opened with, once somebody is signed in: an invite
 * link (`takeInvite`), or one to a person (`takePerson`), whose chat opens, or "New chat" with them
 * picked. Signed out it shows who that is.
 * See the README.
 */

import type { PersonResult } from '@stufftr/plugin-profile';
import { fetchProfiles } from '@stufftr/signer';
import { strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/snackbar';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { takeInvite, takePerson } from '../browser/address';
import type { Chat } from '../chat';
import {
  existingChat,
  NOT_SECURE,
  type OpenedConversation,
  openConversation,
} from '../openConversation';
import { nameOf, pictureOf } from '../people';
import { isAtLeast } from '../security';
import type { Conversation, Result, SecurityLevel, TransportId } from '../types';
import { ChatElement } from './chatBase';
import { securityChoice } from './chatHeader';
import { type Invite, inviteView, isInvite, joinInvite, lookUpInvite } from './invites';
import { formStyles, newChatStyles } from './listStyles';
import { communityTransport, newChatDialog } from './newChat';
import { selectChat } from './selectChat';

@customElement('str-chat-new')
export class StrChatNew extends ChatElement {
  static override styles = [...strStyles, formStyles, newChatStyles];

  /** What can be started: some of `dm,group,channel,community`; `none` shows nothing */
  @property() create = 'dm,group,community';
  /** A link, channel or group less secure than this isn't opened */
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';

  /** Only its dialogs: the menu's "New" opens them (`show`) */
  @property({ type: Boolean, attribute: 'no-button' }) noButton = false;

  /** Opens a link in the page's address: an invite (`#invite=…`), or a person (`#chat=npub1…`) */
  @property({ type: Boolean }) invites = false;

  @state() _new = false;
  /** A link from the address, until somebody is signed in: in memory only, it holds a secret */
  @state() _link?: string;
  /** Whom a link in the address leads to, until somebody is signed in */
  @state() _person?: string;
  /** Who a new chat starts with; `_members`: those picked in its dialog */
  @state() _picked: readonly PersonResult[] = [];
  _members: readonly string[] = [];
  @state() _error = '';
  /** A chat is being started: its dialog is hidden, so the signer's questions can be answered */
  @state() _starting = false;
  @state() _default: TransportId | 'auto' = 'auto';
  /** Not everyone can use the most secure chat: the user decides */
  @state() _choice?: Extract<OpenedConversation, { type: 'choose' }>;
  /** An invite link the user opened: shown before they join */
  @state() _invite?: Invite;
  _title = '';

  override _started(): void {
    this._close();
    this._follow();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    addEventListener('hashchange', this._address);
    this._address();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    removeEventListener('hashchange', this._address);
  }

  _address = (): void => {
    if (!this.invites) return;
    this._link = takeInvite() ?? this._link;
    this._person = takePerson() ?? this._person;
    this._follow();
  };

  _follow(): void {
    const { _link: link, _person: person, _chat: chat } = this;
    if (!chat) return;
    this._link = undefined;
    this._person = undefined;
    if (link) this.openLink(link);
    else if (person) void this._openPerson(chat, person);
  }

  /** The chat with a person, if there is one; else it is the user who starts it */
  async _openPerson(chat: Chat, person: string): Promise<void> {
    const others = person === chat.pubkey ? [] : [person];
    const known = await existingChat(chat, others, { minSecurity: this.minSecurity });
    if (chat !== this._chat) return;
    if (known) {
      this._select(known);
      return;
    }
    await fetchProfiles([person]).catch(() => undefined);
    if (chat !== this._chat) return;
    const picture = pictureOf(person);
    this.show({ id: person, label: nameOf(person), ...(picture ? { picture } : {}) });
  }

  /** Opens the dialog, with `person` picked (e.g. in a menu's "New") */
  show(person?: PersonResult): void {
    const chat = this._chat;
    if (!chat) return;
    this._picked = person ? [person] : [];
    this._members = this._picked.map((p) => p.id);
    this._new = true;
    void chat.defaultTransport().then((transport) => {
      this._default = transport ?? 'auto';
    });
  }

  /**
   * An invite link the app was opened with: shows where it leads; joining is the user's click. The
   * link holds a secret: take it out of the address first
   */
  openLink(link: string): void {
    const chat = this._chat;
    if (!chat) return;
    this._new = true; // what goes wrong shows in the dialog
    void this._startWith(() => this._openTarget(chat, link));
  }

  _select(conversation: Conversation): void {
    this._close();
    selectChat(this, this._chat, conversation);
  }

  _setStarting(starting: boolean): void {
    this._starting = starting;
    this.dispatchEvent(
      new CustomEvent('chat-starting', { detail: starting, bubbles: true, composed: true })
    );
  }

  /** The user closed the dialog, or it's hidden while a chat starts */
  _closed(): void {
    if (!this._starting) this._close();
  }

  /** Runs what may ask the signer, without the dialog over it */
  async _startWith(run: () => Promise<void>): Promise<void> {
    if (this._starting) return;
    this._error = '';
    this._setStarting(true);
    await run().catch((e: unknown) => {
      this._error = this._m.failed(e instanceof Error ? e.message : String(e));
    });
    this._setStarting(false);
  }

  _close(): void {
    this._new = false;
    this._picked = [];
    this._members = [];
    this._choice = undefined;
    this._invite = undefined;
    this._error = '';
  }

  /** What was typed to open: an invite link shows where it leads first */
  async _openTarget(chat: Chat, target: string): Promise<void> {
    const invites = chat.transports.find((t) => t.opens?.(target));
    // Channels and groups are public
    if (!isAtLeast(invites?.level ?? 'public', this.minSecurity)) {
      this._take({ success: false, error: new Error(NOT_SECURE) });
      return;
    }
    if (!invites) {
      this._take(await chat.open(target.includes("'") ? 'nip29' : 'nip28', target));
      return;
    }
    const link = { type: 'notJoined', transport: invites.id, target } as const;
    const found = await lookUpInvite(chat, link, this._m);
    if (isInvite(found)) this._invite = found;
    else this._select(found);
  }

  async _found(chat: Chat, title: string, about: string): Promise<void> {
    const transport = communityTransport(chat.transports);
    if (transport) this._take(await chat.create(transport.id, { title, about }));
  }

  async _join(chat: Chat, invite: Invite): Promise<void> {
    const joined = await joinInvite(chat, invite);
    if (joined.success) this._select(joined.data);
    else this._invite = { ...invite, error: this._m.failed(joined.error.message) };
  }

  _take(result: Result<Conversation>): void {
    if (result.success) this._select(result.data);
    else this._error = this._m.failed(result.error.message);
  }

  async _start(title: string): Promise<void> {
    const chat = this._chat;
    const members = this._members;
    if (!chat) return;
    if (members.length === 0) {
      this._error = this._m.noPeople;
      return;
    }
    this._title = title;
    // The transport chosen in the form: with the same people, a chat of another one is not it
    const opened = await openConversation(chat, {
      members,
      transport: this._default,
      ...(title ? { title } : {}),
    });
    if (opened.type === 'open') this._select(opened.conversation);
    else if (opened.type === 'error') this._error = this._m.failed(opened.error.message);
    else if (opened.type === 'choose') {
      await fetchProfiles(members);
      this._choice = opened;
      this._new = false;
    }
  }

  async _use(transport: TransportId, members: readonly string[]): Promise<void> {
    const chat = this._chat;
    const title = this._title;
    if (!chat) return;
    const created = await chat.create(transport, { members, ...(title ? { title } : {}) });
    this._take(created);
  }

  /** While its dialog is out of the way it says that it is at work, in any app's menu too */
  _dialogs() {
    return html`${this._dialog()}
      <str-snackbar .open=${this._starting} .message=${this._m.starting} .duration=${0}></str-snackbar>`;
  }

  _dialog() {
    const { _chat: chat, _m: m, _choice: choice } = this;
    if (choice) {
      return html`<str-dialog .open=${!this._starting} heading=${m.newChat} @close=${() => this._closed()}>
        ${this._error ? html`<div class="str-message str-error" role="alert">${this._error}</div>` : nothing}
        ${securityChoice(choice, chat, m, {
          use: (transport) => void this._startWith(() => this._use(transport, choice.members)),
        })}
      </str-dialog>`;
    }
    const invite = this._invite;
    if (chat && invite) {
      return html`<str-dialog .open=${!this._starting} heading=${m.openInvite} @close=${() => this._closed()}>
        ${inviteView(invite, m, {
          join: () => void this._startWith(() => this._join(chat, invite)),
          cancel: () => this._close(),
        })}
      </str-dialog>`;
    }
    if (!this._new || !chat) return nothing;
    return newChatDialog({
      chat,
      messages: m,
      create: this.create.split(','),
      transports: chat.transports,
      defaultTransport: this._default,
      error: this._error,
      picked: this._picked,
      hidden: this._starting,
      on: {
        start: (title) => void this._startWith(() => this._start(title)),
        people: (pubkeys) => {
          this._members = pubkeys;
          this._error = '';
        },
        channel: (title, about) =>
          void this._startWith(async () =>
            this._take(await chat.create('nip28', { title, about }))
          ),
        community: (title, about) => void this._startWith(() => this._found(chat, title, about)),
        open: (target) => void this._startWith(() => this._openTarget(chat, target)),
        prefer: (transport) => {
          this._default = transport;
          void chat.setDefaultTransport(transport);
        },
        close: () => this._closed(),
      },
    });
  }

  override render() {
    if (!this._chat && this._link && this._ready)
      return html`<p class="str-message" role="status">${this._m.inviteSignIn}</p>`;
    if (!this._chat && this._person && this._ready)
      return html`<str-chat-person
        exportparts="button"
        signed-out
        .pubkey=${this._person}
        .messages=${this._m}
      ></str-chat-person>`;
    if (!this._chat || this.create === 'none') return nothing;
    if (this.noButton) return this._dialogs();
    return html`<button
        type="button"
        class="str-button str-tonal"
        part="button"
        ?disabled=${this._starting}
        @click=${() => this.show()}
      >
        ${this._m.newChat}
      </button>
      ${this._dialogs()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-new': StrChatNew;
  }
}
