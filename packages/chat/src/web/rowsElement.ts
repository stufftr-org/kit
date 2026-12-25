/**
 * <str-chat-rows>: the user's chats as rows, communities as trees of their channels: the entries of
 * `<str-chat-list>`, also in an app's own menu (`<str-app-nav>`). `query` shows those that match.
 * Each has a "⋯" menu and its details. Fires `chat-select`, `chat-thread`, `chat-message` and
 * `chat-left`, as the list does, and `chat-unread` (detail: how many messages are unread in all of
 * them, muted chats aside) and `chat-pinned` (how many are pinned) when the chats were read again. See the README.
 */

import { fetchProfiles } from '@stufftr/signer';
import { strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import type { ChatListener } from '../chat';
import { quickChange } from '../chatDetails';
import type { ChatMessages } from '../chatMessages';
import { communityKey, type PinnedChats, pinnedListEntries } from '../communities';
import {
  type ChatFilter,
  matchesFilter,
  matchesSearch,
  parseChatFilter,
  withSamePeople,
} from '../listFilter';
import { conversationName, conversationPicture, previewText } from '../people';
import { isMuted } from '../settings';
import type { ConversationSummary } from '../summary';
import type { Conversation, SecurityLevel } from '../types';
import { ChatElement } from './chatBase';
import { transportName } from './chatHeader';
import { type DetailsTarget, detailsView, showDetails } from './details';
import { type ListAction, listMenu } from './listMenu';
import { rowsStyles } from './listStyles';
import { menuTree } from './menuTree';
import { avatar, clock, dayName } from './parts';
import { selectChat } from './selectChat';

/** How many messages are unread, or a dot where the user marked the chat */
const unreadBadge = (count: number, m: ChatMessages) => html`<span
  class="str-badge str-primary"
  part="badge"
  aria-label=${count ? m.unread(count) : m.markedUnread}
  >${count || '•'}</span
>`;

@customElement('str-chat-rows')
export class StrChatRows extends ChatElement {
  static override styles = [...strStyles, rowsStyles];

  /** The open conversation's id */
  @property() selected?: string;
  /** The open thread: its first message's id */
  @property({ attribute: 'selected-thread' }) selectedThread?: string;
  /** `nip17,unread`, or an object (`ChatFilter`) */
  @property() filter: string | ChatFilter = '';
  /** Only the chats whose name or last message has this text */
  @property() query = '';
  /** What can be started beside it, for the hint when there are no chats: `none` gives no hint */
  @property() create = 'none';
  /** A less secure transport than this isn't offered in a chat's details */
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';
  /** Whether a chat may be continued over a less secure transport in its details */
  @property({ attribute: 'allow-downgrade', converter: (value) => value !== 'false' })
  allowDowngrade = true;

  /** Pinned chats: `first` on top of the others, `only` them, or `none` apart (`PinnedChats`) */
  @property() pins: PinnedChats = 'first';

  @state() _list: readonly ConversationSummary[] = [];
  /** Communities, and channels with their threads, that are folded (`folded` in their settings) */
  @state() _folded: ReadonlySet<string> = new Set();
  /** Communities the user muted as a whole */
  @state() _muted: ReadonlySet<string> = new Set();
  /** Of what the details show */
  @state() _details?: DetailsTarget;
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
    this.dispatchEvent(new CustomEvent('chat-unread', { detail: this._unread(summaries) }));
    const pinned = this._filtered(summaries).filter((s) => s.settings.pinned).length;
    this.dispatchEvent(new CustomEvent('chat-pinned', { detail: pinned }));
    const people = summaries.flatMap((s) => s.conversation.members.slice(0, 8));
    if ((await fetchProfiles(people)).size > 0) this.requestUpdate();
  }

  _filtered(summaries: readonly ConversationSummary[]): ConversationSummary[] {
    const filter = typeof this.filter === 'string' ? parseChatFilter(this.filter) : this.filter;
    return summaries.filter((s) => matchesFilter(s, filter));
  }

  /** Of the chats the filter shows; those muted, or in a muted community, don't call for attention */
  _unread(summaries: readonly ConversationSummary[]): number {
    return this._filtered(summaries)
      .filter((s) => !isMuted(s.settings))
      .filter((s) => !this._muted.has(communityKey(s.conversation) ?? ''))
      .reduce((all, s) => all + s.unread + s.threads.reduce((sum, t) => sum + t.unread, 0), 0);
  }

  _select(conversation: Conversation, thread?: string): void {
    selectChat(this, this._chat, conversation, thread);
  }

  _act(action: ListAction, { conversation, settings }: ConversationSummary): void {
    const { id } = conversation;
    if (action === 'details') showDetails(this, { panel: 'chat:conversation', conversation: id });
    else void this._chat?.configure(id, quickChange(action, settings));
  }

  /** The draft, or the last message */
  _lastLine({ last, lastText, settings }: ConversationSummary): string {
    if (settings.draft) return this._m.draft(previewText(settings.draft));
    const isFile = last && !lastText && (this._chat?.attachments(last).length ?? 0) > 0;
    const text = isFile ? this._m.file : previewText(lastText);
    return last?.pubkey === this._chat?.pubkey && text ? `${this._m.you}: ${text}` : text;
  }

  _row(summary: ConversationSummary, community?: string) {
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
        ${community ? html`<span>${community}</span>` : nothing}
        ${this._named.has(conversation.id) ? html`<span>${m.transports[conversation.transport] ?? conversation.transport}</span>` : nothing}
        <span title=${`${transportName(conversation.transport, m)} · ${m.levels[level]}`}
          >${settings.pinned ? '📌 ' : ''}${isMuted(settings) ? '🔕 ' : ''}${time}</span
        >
        ${isUnread ? unreadBadge(unread, m) : nothing}
      </div>
    </button>${listMenu(settings, m, (action) => this._act(action, summary))}</div>`;
  }

  override render() {
    const { _chat: chat, _m: m } = this;
    const isOnlyPinned = this.pins === 'only';
    if (!chat) return isOnlyPinned ? nothing : this._signIn();
    const shown = this._filtered(this._list).filter((s) =>
      matchesSearch(s, this.query, chat.pubkey, chat.nicknames())
    );
    this._named = withSamePeople(shown);
    return html`${repeat(
      pinnedListEntries(shown, this.pins),
      (entry) => entry.id,
      (entry) =>
        entry.type === 'chat'
          ? this._row(entry.summary, entry.community)
          : menuTree(entry, {
              messages: m,
              self: chat.pubkey,
              // What is searched for must show
              folded: this.query.trim() ? new Set() : this._folded,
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
          shown.length === 0 && !isOnlyPinned
            ? html`<div class="str-empty">
                ${m.noChats}${this.create === 'none' ? nothing : html`<br />${m.noChatsHint}`}
              </div>`
            : nothing
        }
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
    'str-chat-rows': StrChatRows;
  }
}
