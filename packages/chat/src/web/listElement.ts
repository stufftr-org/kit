/**
 * <str-chat-list>: the user's chats over every transport, in one list. Choosing one fires
 * `chat-select` with its conversation, then `chat-thread` when it was a thread in it; `selected` and
 * `selected-thread` mark the open one. Communities are trees of their channels. See the README.
 */

import type { PickedPerson } from '@stufftr/plugin-profile/web/people-search';
import { fetchProfiles } from '@stufftr/signer';
import { strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import type { Chat, ChatListener } from '../chat';
import { quickChange } from '../chatDetails';
import type { ChatMessages } from '../chatMessages';
import { chatListEntries, communityKey } from '../communities';
import {
  type ChatFilter,
  matchesFilter,
  matchesSearch,
  parseChatFilter,
  withSamePeople,
} from '../listFilter';
import { NOT_SECURE, type OpenedConversation, openConversation } from '../openConversation';
import { chatPeople, conversationName, conversationPicture, previewText } from '../people';
import { isAtLeast } from '../security';
import { isMuted } from '../settings';
import type { ConversationSummary } from '../summary';
import type { Conversation, DeviceState, Result, SecurityLevel, TransportId } from '../types';
import { ChatElement } from './chatBase';
import { securityChoice, transportName } from './chatHeader';
import { listStyles } from './chatStyles';
import { type DetailsTarget, detailsView, showDetails } from './details';
import { deviceNotices } from './deviceNotices';
import { type Invite, inviteView, isInvite, joinInvite, lookUpInvite } from './invites';
import { type ListAction, listMenu } from './listMenu';
import { menuTree } from './menuTree';
import { communityTransport, newChatDialog } from './newChat';
import { avatar, clock, dayName } from './parts';
import './offers';
import './syncNotice';

/** How many messages are unread, or a dot where the user marked the chat */
const unreadBadge = (count: number, m: ChatMessages) => html`<span
  class="str-badge str-primary"
  part="badge"
  aria-label=${count ? m.unread(count) : m.markedUnread}
  >${count || '•'}</span
>`;

@customElement('str-chat-list')
export class NostrChatList extends ChatElement {
  static override styles = [...strStyles, listStyles];

  /** The open conversation's id */
  @property() selected?: string;
  /** The open thread: its first message's id */
  @property({ attribute: 'selected-thread' }) selectedThread?: string;
  /** `nip17,unread`, or an object (`ChatFilter`) */
  @property() filter: string | ChatFilter = '';
  /** What can be started: `none`, or some of `dm,group,channel,community` */
  @property() create = 'dm,group,community';
  /** A link, channel or group less secure than this isn't opened, nor offered in a chat's details */
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';
  /** Whether a chat may be continued over a less secure transport in its details */
  @property({ attribute: 'allow-downgrade', converter: (value) => value !== 'false' })
  allowDowngrade = true;

  @state() _list: readonly ConversationSummary[] = [];
  @state() _query = '';
  @state() _new = false;
  /** Who a new chat is with, picked in its dialog */
  @state() _picked: readonly PickedPerson[] = [];
  @state() _error = '';
  /** A chat is being started: its dialog is hidden, so the signer's questions can be answered */
  @state() _starting = false;
  @state() _default: TransportId | 'auto' = 'auto';
  /** Not everyone can use the most secure chat: the user decides */
  @state() _choice?: Extract<OpenedConversation, { type: 'choose' }>;
  /** An invite link the user opened: shown before they join */
  @state() _invite?: Invite;
  /** Communities, and channels with their threads, that are folded (`folded` in their settings) */
  @state() _folded: ReadonlySet<string> = new Set();
  /** Communities the user muted as a whole */
  @state() _muted: ReadonlySet<string> = new Set();
  /** Of what the details show */
  @state() _details?: DetailsTarget;
  @state() _devices?: DeviceState;
  @state() _deviceError = '';
  _title = '';
  _loads = 0;
  /** The load the list shows */
  _shown = 0;
  /** Chats shown with their transport: the same people have another one */
  _named = new Set<string>();

  override _started(): void {
    this._list = [];
    void this._load();
  }

  override _changed: ChatListener = () => void this._load();

  async _load(): Promise<void> {
    const chat = this._chat;
    this._loads += 1;
    const load = this._loads;
    const summaries = (await chat?.list()) ?? [];
    if (!chat || chat !== this._chat) return;
    const foldable = summaries.flatMap(({ conversation: c }) => {
      const community = communityKey(c);
      return community ? [community, c.id] : [];
    });
    const kept = await Promise.all(
      [...new Set(foldable)].map(async (id) => ({ id, settings: await chat.settings(id) }))
    );
    // A later load is done already. One that still runs is no reason to wait: more may follow it
    if (load < this._shown || chat !== this._chat) return;
    this._shown = load;
    this._folded = new Set(kept.filter((k) => k.settings.folded).map((k) => k.id));
    this._muted = new Set(kept.filter((k) => isMuted(k.settings)).map((k) => k.id));
    this._list = summaries;
    this._default = (await chat?.defaultTransport()) ?? 'auto';
    this._devices = await chat?.devices?.state();
    const people = summaries.flatMap((s) => s.conversation.members.slice(0, 8));
    if ((await fetchProfiles(people)).size > 0) this.requestUpdate();
  }

  _select(conversation: Conversation, thread?: string): void {
    this._close();
    void this._chat?.markRead(conversation.id, thread);
    this.dispatchEvent(
      new CustomEvent('chat-select', { detail: conversation, bubbles: true, composed: true })
    );
    if (!thread) return;
    this.dispatchEvent(
      new CustomEvent('chat-thread', { detail: thread, bubbles: true, composed: true })
    );
  }

  _act(action: ListAction, { conversation, settings }: ConversationSummary): void {
    const { id } = conversation;
    if (action === 'details') showDetails(this, { panel: 'chat:conversation', conversation: id });
    else void this._chat?.configure(id, quickChange(action, settings));
  }

  /** The user closed the dialog, or it's hidden while a chat starts */
  _closed(): void {
    if (!this._starting) this._close();
  }

  /** Runs what may ask the signer, without the dialog over it */
  async _startWith(run: () => Promise<void>): Promise<void> {
    if (this._starting) return;
    this._error = '';
    this._starting = true;
    await run().catch((e: unknown) => {
      this._error = this._m.failed(e instanceof Error ? e.message : String(e));
    });
    this._starting = false;
  }

  async _device(action: () => Promise<Result<unknown>>): Promise<void> {
    this._deviceError = '';
    const result = await action().catch((e: unknown) => ({
      success: false as const,
      error: e instanceof Error ? e : new Error(String(e)),
    }));
    if (!result.success) this._deviceError = this._m.failed(result.error.message);
  }

  _close(): void {
    this._new = false;
    this._picked = [];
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
    const members = this._picked.map((p) => p.pubkey);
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

  /** The draft, or the last message */
  _lastLine({ last, lastText, settings }: ConversationSummary): string {
    if (settings.draft) return this._m.draft(previewText(settings.draft));
    const isFile = last && !lastText && (this._chat?.attachments(last).length ?? 0) > 0;
    const text = isFile ? this._m.file : previewText(lastText);
    return last?.pubkey === this._chat?.pubkey && text ? `${this._m.you}: ${text}` : text;
  }

  _row(summary: ConversationSummary) {
    const { conversation, last, unread, settings, level } = summary;
    const m = this._m;
    const self = this._chat?.pubkey ?? '';
    const name = conversationName(conversation, self, m.you, {
      title: settings.title,
      nicknames: this._chat?.nicknames(),
    });
    const isOpen = conversation.id === this.selected;
    const isUnread = unread > 0 || !!settings.unread;
    const time = last
      ? new Date(last.created_at * 1000).toDateString() === new Date().toDateString()
        ? clock(last.created_at)
        : dayName(last.created_at, m)
      : '';
    return html`<div class="chat"><button
      type="button"
      class="str-list-item ${isOpen ? 'str-active' : ''} ${isUnread ? 'unread' : ''}"
      part="card"
      aria-current=${isOpen ? 'true' : 'false'}
      @click=${() => this._select(conversation)}
    >
      ${avatar(name, conversationPicture(conversation, self))}
      <div class="text">
        <div class="name">${name}</div>
        <div class="last">
          ${this._lastLine(summary)}
        </div>
      </div>
      <div class="side">
        ${this._named.has(conversation.id) ? html`<span>${m.transports[conversation.transport] ?? conversation.transport}</span>` : nothing}
        <span title=${`${transportName(conversation.transport, m)} · ${m.levels[level]}`}
          >${settings.pinned ? '📌 ' : ''}${isMuted(settings) ? '🔕 ' : ''}${time}</span
        >
        ${isUnread ? unreadBadge(unread, m) : nothing}
      </div>
    </button>${listMenu(settings, m, (action) => this._act(action, summary))}</div>`;
  }

  _dialogs() {
    const { _chat: chat, _m: m, _choice: choice } = this;
    if (choice) {
      return html`<str-dialog .open=${!this._starting} heading=${m.newChat} @close=${() => this._closed()}>
        ${this._error ? html`<div class="str-message str-error" role="alert">${this._error}</div>` : nothing}
        ${securityChoice(choice, m, {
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
      messages: m,
      create: this.create.split(','),
      transports: chat.transports,
      defaultTransport: this._default,
      error: this._error,
      picked: this._picked,
      known: chatPeople(
        this._list.map((s) => s.conversation),
        chat.pubkey
      ),
      self: chat.pubkey,
      hidden: this._starting,
      on: {
        start: (title) => void this._startWith(() => this._start(title)),
        pick: (person) => {
          this._picked = [...this._picked, person];
          this._error = '';
          // A pasted key comes without its profile: its name once it's loaded
          if (!person.profile) void fetchProfiles([person.pubkey]).then(() => this.requestUpdate());
        },
        unpick: (pubkey) => {
          this._picked = this._picked.filter((p) => p.pubkey !== pubkey);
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
    const { _chat: chat, _m: m } = this;
    if (!chat) return this._signIn();
    const filter = typeof this.filter === 'string' ? parseChatFilter(this.filter) : this.filter;
    const shown = this._list
      .filter((s) => matchesFilter(s, filter))
      .filter((s) => matchesSearch(s, this._query, chat.pubkey, chat.nicknames()));
    this._named = withSamePeople(shown);
    const locked = chat.locked();
    return html`<div class="top" part="header">
        <slot name="start"></slot>
        <h2>${m.chats}</h2>
        ${
          this.create === 'none'
            ? nothing
            : html`<button
                type="button"
                class="str-button str-tonal"
                part="button"
                @click=${() => {
                  this._new = true;
                  this._picked = [];
                }}
              >
                ${m.newChat}
              </button>`
        }
        <slot name="end"></slot>
      </div>
      <div class="search">
        <input
          class="str-input"
          part="input"
          type="search"
          aria-label=${m.search}
          placeholder=${m.search}
          .value=${this._query}
          @input=${(e: Event) => {
            this._query = (e.target as HTMLInputElement).value;
          }}
        />
      </div>
      ${
        locked > 0
          ? html`<div class="top str-message str-info">
              <span class="text">${m.locked(locked)}</span>
              <button
                type="button"
                class="str-button str-tonal str-small"
                part="button"
                @click=${() => void chat.unlock()}
              >
                ${m.unlock}
              </button>
            </div>`
          : nothing
      }
      <str-chat-sync .pubkey=${chat.pubkey} .messages=${m}></str-chat-sync>
      <str-chat-offers
        @chat-sync-show=${() => void this.renderRoot.querySelector('str-chat-sync')?.show()}
        .pubkey=${chat.pubkey}
        .hasChats=${this._list.length > 0}
        .messages=${m}
      ></str-chat-offers>
      ${
        this._starting
          ? html`<div class="str-message str-info" role="status">${m.starting}</div>`
          : nothing
      }
      ${
        chat.devices && this._devices
          ? deviceNotices({
              state: this._devices,
              devices: chat.devices,
              messages: m,
              error: this._deviceError,
              run: (action) => void this._device(action),
            })
          : nothing
      }
      <div class="rows" part="content">
        ${repeat(
          chatListEntries(shown),
          (entry) => entry.id,
          (entry) =>
            entry.type === 'chat'
              ? this._row(entry.summary)
              : menuTree(entry, {
                  messages: m,
                  self: chat.pubkey,
                  // What is searched for must show
                  folded: this._query.trim() ? new Set() : this._folded,
                  muted: this._muted,
                  selected: this.selected,
                  thread: this.selectedThread,
                  select: ({ conversation }, thread) => this._select(conversation, thread),
                  fold: (id, folded) => void chat.configure(id, { folded }),
                  act: (action, summary) => this._act(action, summary),
                  details: ({ conversation: { id: conversation } }) =>
                    showDetails(this, { panel: 'chat:community', conversation }),
                })
        )}
        ${
          shown.length === 0
            ? html`<div class="str-empty">
                ${m.noChats}${this.create === 'none' ? nothing : html`<br />${m.noChatsHint}`}
              </div>`
            : nothing
        }
      </div>
      ${this._dialogs()}
      ${detailsView(this, chat, {
        open: (conversation) => this._select(conversation),
        left: (gone) =>
          void this.dispatchEvent(
            new CustomEvent('chat-left', { detail: gone, bubbles: true, composed: true })
          ),
        jump: (conversation, message) => {
          this._select(conversation);
          this.dispatchEvent(
            new CustomEvent('chat-message', { detail: message, bubbles: true, composed: true })
          );
        },
      })}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-list': NostrChatList;
  }
}
