/**
 * <str-chat>: one conversation: a private chat, a group, or a public channel. What it opens:
 * `conversation` (an id from the list), or `target` / `members` with `transport` (default `auto`:
 * the most secure one everyone can use). See the README for its attributes, events and parts.
 */

import { fetchProfiles } from '@stufftr/signer';
import { strStyles } from '@stufftr/ui/web';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { MessageAction } from '../actions';
import { guestChat, isGuest, pageChat } from '../browser/chats';
import type { Chat, ChatListener } from '../chat';
import {
  type ChatForm,
  chatFormOf,
  DEFAULT_CHAT_PLUGINS,
  showsPlugin,
  viewPluginsOf,
} from '../chatForm';
import { deletion, reaction, reshare } from '../messages';
import { type OpenedConversation, openConversation, parsePeople } from '../openConversation';
import { nameOf } from '../people';
import { type ChatSettings, hideMessages } from '../settings';
import { type TimelineEntry, timeline } from '../timeline';
import type {
  ChatMessage,
  Conversation,
  MessageDraft,
  Result,
  SecurityLevel,
  TransportId,
} from '../types';
import { ChatElement } from './chatBase';
import { type ChatConfig, configProperties } from './chatConfig';
import { actionDialog, inviteDialog, upgradeOffer, withoutConversation } from './chatDialogs';
import { createDraftSync, refreshOpenSettings } from './chatDraft';
import { chatHeader, transportName } from './chatHeader';
import { lowerTransports, menuItems, menuItemView } from './chatMenu';
import { loadForm, sendFromInput } from './chatSend';
import { chatStyles } from './chatStyles';
import './inputElement';
import { messageList, showMessage } from './messageList';
import './waitingElement';
import type { Action } from '@stufftr/plugins/actions';
import type { RowContext } from './messageRow';

const list = (text: string | undefined): string[] => (text ?? '').split(/[\s,]+/).filter(Boolean);

@customElement('str-chat')
export class NostrChat extends ChatElement {
  static override styles = [...strStyles, chatStyles];

  @property() conversation?: string;
  @property() transport: TransportId | 'auto' = 'auto';
  @property() target?: string;
  @property() members?: string;
  @property() relays?: string;
  /** Shorthand for the input's form, and the views; `input` and `view-plugins` say each */
  @property() plugins?: string;
  /** What the input offers (`ChatForm`): JSON, a manifest's `30078:` address, or the object */
  @property() input?: string | ChatForm;
  /** Which plugins' views show in messages; `*` for all */
  @property({ attribute: 'view-plugins' }) viewPlugins?: string;
  @property() mode: 'read' | 'write' | 'read-write' = 'read-write';
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';
  @property({
    attribute: 'allow-downgrade',
    converter: (value) => value !== 'false',
  })
  allowDowngrade = true;
  /** Photos and files get a button of their own next to the + menu, not an item in it */
  @property({ type: Boolean, attribute: 'files-button' }) filesButton = false;
  @property() heading = '';
  @property({ type: Object }) config?: ChatConfig;

  @state() _opened: OpenedConversation = { type: 'none' };
  @state() _opening = false;
  @state() _settings: ChatSettings = {};
  @state() _form: ChatForm = chatFormOf(DEFAULT_CHAT_PLUGINS);
  @state() _text = '';
  @state() _replyTo?: TimelineEntry;
  @state() _editing?: TimelineEntry;
  @state() _uploading = false;
  @state() _notice = '';
  @state() _upgrade?: TransportId;
  @state() _inviting = false;
  /** What an action shows in a dialog */
  @state() _panel?: { label: string; view: HTMLElement };
  _unwatch?: () => void;
  _asked = '';
  _draftSync = createDraftSync();

  get _open(): Conversation | undefined {
    const opened = this._opened;
    return opened.type === 'open' ? this._chat?.conversation(opened.conversation.id) : undefined;
  }

  get _transport() {
    return this._chat?.transports.find((t) => t.id === this._open?.transport);
  }

  get _viewPlugins(): readonly string[] {
    return viewPluginsOf(this._form, this.viewPlugins ? list(this.viewPlugins) : undefined);
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('config') && this.config) {
      Object.assign(this, configProperties(this.config));
    }
    if (changed.has('input') || changed.has('plugins')) {
      const plugins = this.plugins === undefined ? DEFAULT_CHAT_PLUGINS : list(this.plugins);
      void loadForm(this.input, plugins).then((form) => {
        this._form = form;
      });
    }
    super.willUpdate(changed);
  }

  override updated(): void {
    void this._openAsked();
  }

  override disconnectedCallback(): void {
    this._draftSync.flush();
    super.disconnectedCallback();
    this._unwatch?.();
    this._asked = '';
  }

  override _guest(): Promise<Chat> | undefined {
    return guestChat();
  }

  override _started(): void {
    this._asked = '';
    this._opened = { type: 'none' };
  }

  /** Opens what the attributes ask for, once for the same ones */
  async _openAsked(): Promise<void> {
    const { _chat: chat, conversation, transport, target, members, relays } = this;
    const { minSecurity, allowDowngrade } = this;
    const asked = JSON.stringify([
      conversation,
      transport,
      target,
      members,
      relays,
      minSecurity,
      allowDowngrade,
    ]);
    if (!chat || asked === this._asked) return;
    this._asked = asked;
    this._opening = true;
    const opened = await openConversation(chat, {
      transport,
      ...(conversation || target ? { target: conversation ?? target } : {}),
      members: list(members),
      relays: list(relays),
      minSecurity,
      allowDowngrade,
    });
    if (this._asked !== asked) return;
    this._opening = false;
    await this._show(opened);
  }

  async _show(opened: OpenedConversation): Promise<void> {
    const chat = this._chat;
    this._draftSync.flush();
    this._unwatch?.();
    this._unwatch = undefined;
    this._upgrade = undefined;
    this._replyTo = undefined;
    this._editing = undefined;
    this._notice = '';
    this._opened = opened;
    if (!chat || opened.type !== 'open') return;
    const { id, members } = opened.conversation;
    this._unwatch = chat.watch(id);
    this._settings = await chat.settings(id);
    this._draftSync.reset();
    this._text = this._settings.draft ?? '';
    void fetchProfiles([...members]).then(() => this.requestUpdate());
    this.dispatchEvent(new CustomEvent('chat-open', { detail: opened.conversation }));
    void this._read();
    const own = this._transport;
    if (own?.level !== 'basic' || this._settings.acceptedDowngrade) return;
    const others = members.filter((m) => m !== chat.pubkey);
    const best = await chat.choose(others);
    if (best.type === 'use' && best.level === 'high' && this._open?.id === id) {
      this._upgrade = best.transport;
    }
  }

  override _changed: ChatListener = ({ conversation, message }) => {
    // The chat asked for has come (its transport loaded after the page asked)
    if (conversation && this._opened.type === 'error' && conversation === this.conversation) {
      this._asked = '';
      void this._openAsked();
      return;
    }
    if (conversation && conversation !== this._open?.id) return;
    if (message) {
      void fetchProfiles([message.pubkey]).then(() => this.requestUpdate());
      void this._read();
    }
    refreshOpenSettings(this);
    this.requestUpdate();
  };

  async _read(): Promise<void> {
    const { _chat: chat, _open: open } = this;
    if (chat && open && document.visibilityState === 'visible') await chat.markRead(open.id);
  }

  _report<T>(result: Result<T>): void {
    if (!result.success) this._notice = this._m.failed(result.error.message);
  }

  /** The chat to write with: a guest signs in first */
  async _writer(): Promise<Chat | undefined> {
    const chat = this._chat;
    if (!chat || !isGuest(chat)) return chat;
    const own = await pageChat().catch(() => undefined);
    if (!own) {
      this._notice = this._m.signInHint;
      return undefined;
    }
    const at = this._open;
    if (at) await own.open(at.transport, at.target, at.relays);
    void this._connect();
    return own;
  }

  async _send(draft: MessageDraft): Promise<void> {
    const id = this._open?.id;
    const chat = await this._writer();
    if (!chat || !id) return;
    this._notice = '';
    this._report(await chat.send(id, draft));
  }

  _setDraft(text: string, immediate = false): void {
    this._text = text;
    const { _chat: chat, _open: open } = this;
    if (chat && open && !this._editing) this._draftSync.save(chat, open.id, text, immediate);
  }

  _cancel(): void {
    if (this._editing) this._text = '';
    this._editing = undefined;
    this._replyTo = undefined;
  }

  /**
   * Continues with the same people over another transport; `lower`: the user chose a less secure
   * one, so a better one isn't offered later
   */
  async _switchTo(
    transport: TransportId,
    members: readonly string[],
    lower = false
  ): Promise<void> {
    const chat = this._chat;
    if (!chat) return;
    const others = members.filter((m) => m !== chat.pubkey);
    const created = await chat.create(transport, { members: others });
    this._report(created);
    if (!created.success) return;
    if (lower) await chat.configure(created.data.id, { acceptedDowngrade: true });
    await this._show({ type: 'open', conversation: created.data });
  }

  _switchDown(transport: TransportId): void {
    if (
      confirm(`${this._m.continueWith(transportName(transport, this._m))}? ${this._m.lessWarning}`)
    ) {
      void this._switchTo(transport, this._open?.members ?? [], true);
    }
  }

  async _configure(change: ChatSettings): Promise<void> {
    const { _chat: chat, _open: open } = this;
    if (!chat || !open) return;
    await chat.configure(open.id, change);
    this._settings = await chat.settings(open.id);
  }

  async _leave(): Promise<void> {
    const { _chat: chat, _open: open } = this;
    if (!chat || !open || !confirm(this._m.leaveConfirm)) return;
    const left = await chat.leave(open.id);
    this._report(left);
    if (!left.success) return;
    this._opened = { type: 'none' };
    this.dispatchEvent(new CustomEvent('chat-left', { detail: open }));
  }

  async _invite(text: string): Promise<void> {
    const { _chat: chat, _open: open } = this;
    const people = parsePeople(text);
    if (!chat || !open) return;
    this._inviting = false;
    if (!people) this._notice = this._m.notPeople;
    for (const person of people ?? []) this._report(await chat.invite(open.id, person));
  }

  _act(action: MessageAction, message: ChatMessage): void {
    const { _chat: chat, _open: conversation, _transport: transport } = this;
    if (!chat || !conversation || !transport) return;
    const view = action.run({
      message,
      conversation,
      level: transport.level,
      pubkey: chat.pubkey,
      reply: (draft) => chat.send(conversation.id, draft),
    });
    if (view instanceof HTMLElement) this._showPanel(action.label, view);
  }

  /** Shows `view` in a dialog until it fires `close`, or `chat-jump` with a message's id */
  _showPanel(label: string, view: HTMLElement): void {
    const close = () => {
      if (this._panel?.view === view) this._panel = undefined;
    };
    view.addEventListener('close', close, { once: true });
    view.addEventListener('chat-jump', (e) => {
      close();
      void this.updateComplete.then(() => showMessage(this, (e as CustomEvent<string>).detail));
    });
    this._panel = { label, view };
  }

  async _showItem(item: Action, chat: Chat, open: Conversation): Promise<void> {
    this._showPanel(item.label ?? item.id, await menuItemView(item, chat, open, this._m));
  }

  _rowContext(chat: Chat, conversation: Conversation, level: SecurityLevel): RowContext {
    const hidden = new Set(this._settings.hiddenMessages ?? []);
    const entries = timeline(chat.messages(conversation.id), chat.pubkey).filter(
      (e) => !hidden.has(e.message.id)
    );
    return {
      chat,
      conversation,
      level,
      plugins: this._viewPlugins,
      messages: this._m,
      trusted: entries.some((e) => e.message.pubkey === chat.pubkey),
      canWrite: this.mode !== 'read',
      entries: new Map(entries.map((e) => [e.message.id, e])),
      on: {
        react: (message, emoji, image) => void this._send(reaction(message, emoji, image)),
        reply: (entry) => {
          this._editing = undefined;
          this._replyTo = entry;
        },
        edit: (entry) => {
          this._replyTo = undefined;
          this._editing = entry;
          this._text = entry.text;
        },
        send: (draft) => void this._send(draft),
        remove: (message) => void this._send(deletion(message)),
        hideForMe: (message) =>
          void this._configure({
            hiddenMessages: hideMessages(this._settings.hiddenMessages, [message.id]),
          }),
        shareAgain: (message) => {
          const again = reshare(message);
          if (again) void this._send(again);
        },
        retry: (message) => void chat.retry(conversation.id, message).then((r) => this._report(r)),
        act: (action, message) => this._act(action, message),
        show: (label, view) => this._showPanel(label, view),
        report: (result) => this._report(result),
        jump: (id) => showMessage(this, id),
      },
    };
  }

  _input(conversation: Conversation, level: SecurityLevel) {
    const m = this._m;
    const { _replyTo: to, _editing: editing } = this;
    const context = editing
      ? m.editing
      : to
        ? `${m.replyingTo(nameOf(to.message.pubkey))}: ${to.text}`
        : '';
    const people =
      conversation.members.length > 0
        ? conversation.members
        : [...new Set(this._chat?.messages(conversation.id).map((e) => e.pubkey))];
    return html`<str-chat-waiting
        .chat=${this._chat}
        .conversation=${conversation.id}
        .messages=${m}
      ></str-chat-waiting>
      <str-chat-input
      exportparts="input, button, primary, hint"
      .text=${this._text}
      .context=${context}
      .people=${people.filter((p) => p !== this._chat?.pubkey)}
      .form=${this._form}
      .mentions=${showsPlugin(this._viewPlugins, 'profile')}
      .security=${`${transportName(conversation.transport, m)} · ${m.levels[level]}`}
      .securityHint=${m.levelHints[level]}
      ?uploading=${this._uploading}
      ?files-button=${this.filesButton}
      .messages=${m}
      @chat-text=${(e: CustomEvent<string>) => this._setDraft(e.detail)}
      @chat-send=${({
        detail,
      }: CustomEvent<{ draft?: MessageDraft; text?: string; files?: File[] }>) =>
        detail.draft
          ? void this._send(detail.draft)
          : void sendFromInput(this, detail.text ?? '', detail.files)}
      @chat-cancel=${() => this._cancel()}
    ></str-chat-input>`;
  }

  _dialogs() {
    if (this._panel) {
      return actionDialog(this._panel, () => {
        this._panel = undefined;
      });
    }
    return this._inviting
      ? inviteDialog(this._m, {
          add: (people) => void this._invite(people),
          close: () => {
            this._inviting = false;
          },
        })
      : nothing;
  }

  _without() {
    const guest = !!(this._chat && isGuest(this._chat));
    const needsSignIn = guest && (!!this.members || this._opened.type === 'error');
    return withoutConversation(this._opened, this._opening, needsSignIn, this._m, {
      signIn: () => this._signIn(),
      invite: () => {
        void navigator.clipboard.writeText(this._m.inviteText);
        this._notice = this._m.invited;
      },
      use: (transport) => {
        if (this._opened.type === 'choose') void this._switchTo(transport, this._opened.members);
      },
    });
  }

  override render() {
    const { _chat: chat, _open: conversation, _transport: transport, _m: m } = this;
    if (!chat) return this._signIn();
    const notice = this._notice
      ? html`<div class="notice str-message" role="status">${this._notice}</div>`
      : nothing;
    if (!conversation || !transport)
      return html`<slot name="back"></slot>${this._without()}${notice}`;
    const { level } = transport;
    return html`${chatHeader({
      conversation,
      level,
      settings: this._settings,
      pubkey: chat.pubkey,
      heading: this.heading,
      messages: m,
      canInvite: transport.capabilities.invite,
      lower: this.allowDowngrade ? lowerTransports(chat, level, this.minSecurity) : [],
      items: menuItems(this, chat, conversation, m),
      on: {
        configure: (change) => void this._configure(change),
        invite: () => {
          this._inviting = true;
        },
        switchTo: (id) => this._switchDown(id),
        show: (item) => void this._showItem(item, chat, conversation),
        leave: () => void this._leave(),
      },
    })}
      ${this._upgrade ? upgradeOffer(m, () => void this._switchTo(this._upgrade ?? '', conversation.members)) : nothing}
      <div class="scroll">
        ${this.mode === 'write' ? nothing : messageList(this._rowContext(chat, conversation, level))}
      </div>
      ${notice}${this.mode === 'read' ? nothing : this._input(conversation, level)}
      ${this._dialogs()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat': NostrChat;
  }
}
