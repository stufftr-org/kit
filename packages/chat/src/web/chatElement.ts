/**
 * <str-chat>: one conversation: a private chat, a group, or a public channel. What it opens:
 * `conversation` (an id from the list), or `target` / `members` with `transport` (default `auto`:
 * the most secure one everyone can use). See the README for its attributes, events and parts.
 */

import { fetchProfiles } from '@stufftr/signer';
import { strStyles } from '@stufftr/ui/web';
import { fileDropStyles, takeDroppedFiles } from '@stufftr/ui/web/file-drop';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { MessageAction } from '../actions';
import { guestChat, isGuest, pageChat } from '../browser/chats';
import { onHistorySync } from '../browser/history';
import { onPageLeave } from '../browser/pageLeave';
import type { Chat, ChatListener } from '../chat';
import { type ChatForm, chatFormOf, DEFAULT_CHAT_PLUGINS, viewPluginsOf } from '../chatForm';
import { createDraftSync, refreshOpenSettings } from '../draftSync';
import type { NavCommand } from '../keyboardNav';
import { type OpenedConversation, openConversation, switchTransport } from '../openConversation';
import { createPendingDelete } from '../pendingDelete';
import { startsWithPeople } from '../security';
import { type ChatSettings, type DraftFile, staysHere } from '../settings';
import { inThread } from '../threads';
import type { TimelineEntry } from '../timeline';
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
import { actionDialog, upgradeOffer } from './chatDialogs';
import { headerOf, menuItemView } from './chatMenu';
import {
  buildRowContext,
  commitPendingDelete,
  deleteUndoSnackbar,
  handleNavCommand,
  renderPinnedBar,
  selectionActions,
} from './chatRowContext';
import { blockedNote, chatInputView, closedNote, loadForm, showFiles } from './chatSend';
import { chatStyles } from './chatStyles';
import type { InviteRelays } from './communityElement';
import { communityView } from './communityView';
import { type CustomEmoji, loadCustomEmoji } from './customEmoji';
import { type DetailsTarget, detailsView } from './details';
import type { RowContext } from './messageRow';
import './inputElement';
import { followInvite, withoutOpen } from './invites';
import { messageList } from './messageList';
import './waitingElement';
import type { Action } from '@stufftr/plugins/actions';
import { selectionBar } from './selectionBar';
import { selectionBarStyles } from './selectionBarStyles';
import { draftHere, followMenu, goTo, jumpTo, tellOpen, threadBar, threadRoot } from './threadView';

const list = (text: string | undefined): string[] => (text ?? '').split(/[\s,]+/).filter(Boolean);

@customElement('str-chat')
export class NostrChat extends ChatElement {
  static override styles = [...strStyles, fileDropStyles, chatStyles, selectionBarStyles];

  @property() conversation?: string;
  /** Instead of a conversation: a community's id (`concord:…`) or invite link, and one channel of it */
  @property() community?: string;
  @property() channel?: string;
  @property({ attribute: false }) inviteRelays?: InviteRelays;
  @property() transport: TransportId | 'auto' = 'auto';
  @property() target?: string;
  /** The open thread: its first message's id */
  @property() thread?: string;
  @property() members?: string;
  @property() relays?: string;
  /** Shorthand for the input's form, and the views; `input` and `view-plugins` say each */
  @property() plugins?: string;
  /** What the input offers (`ChatForm`): JSON, a manifest's `30078:` address, or the object */
  @property() input?: string | ChatForm;
  /** The app's own form in the input's place: a manifest's address. The user can still write */
  @property() form?: string;
  /** Which plugins' views show in messages; `*` for all */
  @property({ attribute: 'view-plugins' }) viewPlugins?: string;
  @property() mode: 'read' | 'write' | 'read-write' = 'read-write';
  @property() heading = '';
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';
  @property({ attribute: 'allow-downgrade', converter: (value) => value !== 'false' })
  allowDowngrade = true;
  @property({ type: Object }) config?: ChatConfig;
  /** Photos and files get a button of their own next to the + menu, not an item in it */
  @property({ type: Boolean, attribute: 'files-button' }) filesButton = false;

  @state() _opened: OpenedConversation = { type: 'none' };
  @state() _opening = false;
  @state() _settings: ChatSettings = {};
  @state() _form: ChatForm = chatFormOf(DEFAULT_CHAT_PLUGINS);
  @state() _text = '';
  /** The open draft's files, loaded from this device where they are here */
  @state() _files: readonly DraftFile[] = [];
  @state() _customEmoji: readonly CustomEmoji[] = [];
  @state() _fileProblem = '';
  @state() _replyTo?: TimelineEntry;
  @state() _editing?: TimelineEntry;
  @state() _filesState?: 'adding' | 'uploading' | undefined;
  @state() _notice = '';
  @state() _upgrade?: TransportId;
  @state() _switching = false;
  /** The chat that went on without somebody (`movedTo`) the user writes in all the same (#1081) */
  @state() _writesAnyway = '';
  /** Of what the details show */
  @state() _details?: DetailsTarget;
  @state() _pinIndex = 0;
  @state() _navId?: string;
  @state() _selected?: Set<string>;
  /** Messages someone else took away that the user wants to see: until the chat is opened again */
  @state() _revealed: ReadonlySet<string> = new Set();
  @state() _undoCount = 0;
  /** What an action shows in a dialog */
  @state() _panel?: { label: string; view: HTMLElement };
  _unwatch?: () => void;
  _unleave?: () => void;
  _asked = '';
  _draftSync = createDraftSync();
  _pendingDelete = createPendingDelete((id, ids) => void commitPendingDelete(this, id, ids));

  get _open(): Conversation | undefined {
    const opened = this._opened;
    return opened.type === 'open' ? this._chat?.conversation(opened.conversation.id) : undefined;
  }

  get _transport() {
    return this._chat?.transports.find((t) => t.id === this._open?.transport);
  }

  get _threadRoot(): ChatMessage | undefined {
    return threadRoot(this);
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
    if (changed.has('thread') && this._open) this._entered();
    super.willUpdate(changed);
  }

  override updated(): void {
    void this._openAsked();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const stops = [
      followMenu(this),
      onHistorySync(() => this.requestUpdate()),
      takeDroppedFiles(this, () => {
        const input = this.renderRoot.querySelector('str-chat-input');
        return input?.takesFiles ? (files) => input._keep(files) : undefined;
      }),
      onPageLeave(() => {
        this._draftSync.flush();
        this._flushPendingDelete();
      }),
    ];
    this._unleave = () => {
      for (const stop of stops) stop();
    };
  }

  override disconnectedCallback(): void {
    this._unleave?.();
    this._unleave = undefined;
    this._draftSync.flush();
    this._flushPendingDelete();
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
    // Meanwhile something else was asked for, or of another chat (the guest's, until sign-in)
    if (this._asked !== asked || this._chat !== chat) return;
    this._opening = false;
    await this._show(opened);
  }

  async _show(opened: OpenedConversation): Promise<void> {
    const chat = this._chat;
    this._draftSync.flush();
    this._flushPendingDelete();
    this._unwatch?.();
    this._unwatch = undefined;
    this._upgrade = undefined;
    this._details = undefined;
    this._reset();
    this._pinIndex = 0;
    this._revealed = new Set();
    this._notice = '';
    this._opened = opened;
    if (opened.type === 'notJoined') void followInvite(this, opened);
    if (!chat || opened.type !== 'open') return;
    const { id, members } = opened.conversation;
    this._unwatch = chat.watch(id);
    this._settings = await chat.settings(id);
    this._draftSync.reset();
    this._text = draftHere(this);
    void showFiles(this);
    void loadCustomEmoji(this);
    void fetchProfiles([...members]).then(() => this.requestUpdate());
    this.dispatchEvent(new CustomEvent('chat-open', { detail: opened.conversation }));
    void this._read();
    const own = this._transport;
    if (own?.level !== 'basic' || !startsWithPeople(own) || staysHere(this._settings)) return;
    const others = members.filter((m) => m !== chat.pubkey);
    const best = await chat.choose(others);
    if (best.type === 'use' && best.level === 'high' && this._open?.id === id) {
      this._upgrade = best.transport;
    }
  }

  _reset(): void {
    this._replyTo = undefined;
    this._editing = undefined;
    this._navId = undefined;
    this._selected = undefined;
  }

  /** Into a thread of the open chat, or back to its channel */
  _entered(): void {
    this._draftSync.flush();
    this._reset();
    this._text = draftHere(this);
    void showFiles(this);
    void this._read();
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
    void refreshOpenSettings(this).then(() => showFiles(this));
    this.requestUpdate();
  };

  async _read(): Promise<void> {
    const { _chat: chat, _open: open } = this;
    if (chat && open && document.visibilityState === 'visible')
      await chat.markRead(open.id, this._threadRoot?.id);
  }

  _report<T>(result: Result<T>): void {
    if (!result.success) this._notice = this._m.failed(result.error.message);
  }

  /** The chat to write with: a guest signs in first */
  async _writer(): Promise<Chat | undefined> {
    const { _chat: chat, _threadRoot: root } = this;
    if (!chat || !isGuest(chat)) return chat && root ? inThread(chat, root) : chat;
    const own = await pageChat().catch(() => undefined);
    if (!own) {
      this._notice = this._m.signInHint;
      return undefined;
    }
    const at = this._open;
    if (at) await own.open(at.transport, at.target, at.relays);
    void this._connect();
    return root ? inThread(own, root) : own;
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
    if (chat && open && !this._editing)
      this._draftSync.save(chat, open.id, text, immediate, this._threadRoot?.id);
  }

  _cancel(): void {
    if (this._editing) this._text = '';
    this._editing = undefined;
    this._replyTo = undefined;
    this._navId = undefined;
  }

  _onNav(command: NavCommand): void {
    handleNavCommand(this, command);
  }

  /** Continues with the same people over a more secure transport */
  async _switchTo(transport: TransportId, members: readonly string[]): Promise<void> {
    const chat = this._chat;
    if (!chat || this._switching) return;
    this._switching = true;
    const opened = await switchTransport(chat, members, transport);
    this._switching = false;
    if (opened.type === 'error') this._notice = this._m.failed(opened.error.message);
    else await this._show(opened);
  }

  /** The offer of a more secure chat; closed, it isn't made again in this chat */
  _offer({ members }: Conversation) {
    return upgradeOffer(this._m, this._switching, {
      use: () => void this._switchTo(this._upgrade ?? '', members),
      close: () => {
        this._upgrade = undefined;
        void this._configure({ acceptedDowngrade: true });
      },
    });
  }

  async _configure(change: ChatSettings): Promise<void> {
    const { _chat: chat, _open: open } = this;
    if (!chat || !open) return;
    await chat.configure(open.id, change);
    this._settings = await chat.settings(open.id);
  }

  _act(action: MessageAction, message: ChatMessage): void {
    const { _chat: chat, _open: conversation, _transport: transport } = this;
    if (!chat || !conversation || !transport) return;
    const view = action.run({
      message,
      conversation,
      level: transport.level,
      pubkey: chat.pubkey,
      reply: async (draft) => ((await this._writer()) ?? chat).send(conversation.id, draft),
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
      void jumpTo(this, (e as CustomEvent<string>).detail);
    });
    this._panel = { label, view };
  }

  /** Goes to a message of `conversation`, once that is open; into its thread, or out of one */
  showMessage(id: string): void {
    const { conversation } = this;
    if (this._open?.id === conversation) {
      void jumpTo(this, id);
      return;
    }
    const opened = (e: Event) => {
      if ((e as CustomEvent<Conversation>).detail.id === conversation) void jumpTo(this, id);
    };
    this.addEventListener('chat-open', opened, { once: true });
  }

  async _showItem(item: Action, chat: Chat, open: Conversation): Promise<void> {
    this._showPanel(item.label ?? item.id, await menuItemView(item, chat, open, this._m));
  }

  _queueDeleteForMe(ids: readonly string[]): void {
    const open = this._open;
    if (!open) return;
    const queued = this._pendingDelete.queue(open.id, ids);
    this._undoCount = queued?.ids.length ?? 0;
    this.requestUpdate();
  }

  _undoDeleteForMe(): void {
    this._pendingDelete.undo();
    this._undoCount = 0;
    this.requestUpdate();
  }

  _flushPendingDelete(): void {
    this._pendingDelete.flush();
    this._undoCount = 0;
  }

  /** Under the messages: what is done with those picked, else where the user writes */
  _bottom(
    rowContext: RowContext | undefined,
    chat: Chat,
    conversation: Conversation,
    level: SecurityLevel
  ) {
    const { _m: m } = this;
    if (this._selected && rowContext)
      return selectionBar({
        count: this._selected.size,
        messages: m,
        on: selectionActions(this, chat, level, rowContext.entries),
      });
    if (this.mode === 'read') return nothing;
    return conversation.closed || conversation.readOnly
      ? closedNote(conversation, m)
      : (blockedNote(this, conversation) ?? chatInputView(this, conversation, level));
  }

  override render() {
    const { _chat: chat, _open: conversation, _transport: transport } = this;
    if (this.community) return communityView(this);
    if (!chat) return this._signIn();
    const notice = this._notice
      ? html`<div class="notice str-message" role="status">${this._notice}</div>`
      : nothing;
    if (!conversation || !transport)
      return html`<slot name="back"></slot>${withoutOpen(this)}${notice}`;
    const { level } = transport;
    const rowContext =
      this.mode === 'write' ? undefined : buildRowContext(this, chat, conversation, level);
    const { _threadRoot: root } = this;
    return html`${root ? threadBar(this, chat, conversation, root) : headerOf(this, chat, conversation, transport)}
      ${this._upgrade ? this._offer(conversation) : nothing}
      ${rowContext ? renderPinnedBar(this, rowContext.entries) : nothing}
      <div class="scroll">${rowContext ? messageList(rowContext) : nothing}</div>
      ${notice}${this._bottom(rowContext, chat, conversation, level)}
      ${
        this._panel
          ? actionDialog(this._panel, () => {
              this._panel = undefined;
            })
          : nothing
      }
      ${detailsView(this, chat, {
        open: (next) => goTo(this, next),
        left: (gone) => {
          this._opened = { type: 'none' };
          this.dispatchEvent(new CustomEvent('chat-left', { detail: gone }));
          tellOpen(this, '');
        },
        jump: (_conversation, id) => void jumpTo(this, id),
      })}${deleteUndoSnackbar(this)}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat': NostrChat;
  }
}
