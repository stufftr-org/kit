/**
 * <str-chat-posts>: a chat's private posts, from the chat's "⋯" menu. A composer that publishes to
 * the members' space, and its posts. For end-to-end encrypted chats with members
 * (`hasPrivateSpace`: Marmot, NIP-17 groups and one-to-one chats), with rows the app opens
 * (`startChatHistory({ open })`). Parts: `error`, `button`.
 */

import '@stufftr/web/post';
import { kindPostType } from '@stufftr/manifest/kindPostTypes';
import type { SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { groupRows } from '../browser/history';
import type { Chat } from '../chat';
import { type GroupSpace, groupSpace } from '../groupSpace';
import { conversationName } from '../people';
import { isOneToOne } from '../security';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from './chatMessages';

// Module state: a group's space stays open once opened, for its composers and views
const spaces = new Map<string, GroupSpace>();

const POSTS = [{ kinds: [1] }];
/** What changes the list: posts, and deletion requests (the space leaves deleted posts out, #691) */
const CHANGES = [...POSTS, { kinds: [5] }];
/** What the group's composer writes: a kind 1 note */
const COMPOSED = kindPostType(1).id;

async function spaceOf(
  chat: Chat,
  conversation: string,
  you: string
): Promise<GroupSpace | undefined> {
  const key = `${chat.pubkey}:${conversation}`;
  const known = spaces.get(key);
  if (known) return known;
  const rows = await groupRows()?.();
  if (!rows) return undefined;
  const open = chat.conversation(conversation);
  // Shown where the composer offers it
  const name = open ? conversationName(open, chat.pubkey, you) : conversation;
  const space = groupSpace(chat, conversation, name, rows);
  spaces.set(key, space);
  return space;
}

@customElement('str-chat-posts')
export class StrChatPosts extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-3);
      }
      p {
        margin: 0;
        color: var(--str-color-on-surface-variant);
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property() conversation = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _status: 'opening' | 'open' | 'notOpen' = 'opening';
  @state() _posts: readonly SignedEvent[] = [];
  /** The space's lasting id (`keys.spaceId()`): the same after a group moved (`moveTo`, #691) */
  @state() _space?: string;
  _unsubscribe?: () => void;
  /** Counts the openings: one another conversation or leaving the page overtook stops */
  _opens = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    // Back on the page
    if (this.hasUpdated) void this._open();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('chat') || changed.has('conversation')) void this._open();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._opens += 1;
    this._unsubscribe?.();
    this._unsubscribe = undefined;
  }

  async _open(): Promise<void> {
    const { chat, conversation } = this;
    const opening = ++this._opens;
    this._unsubscribe?.();
    this._unsubscribe = undefined;
    if (!chat || !conversation) return;
    this._status = 'opening';
    this._posts = [];
    const space = await spaceOf(chat, conversation, this.messages.you);
    const started = await space?.start();
    if (opening !== this._opens) return;
    if (!space || !started?.success) {
      this._status = 'notOpen';
      return;
    }
    const show = async () => {
      const found = await space.store.query(POSTS);
      if (opening !== this._opens) return;
      this._posts = found.success ? found.data : [];
    };
    const follow = () => {
      this._space = space.keys.spaceId();
    };
    const stops = [space.store.subscribe(CHANGES, () => void show()), space.keys.subscribe(follow)];
    this._unsubscribe = () => {
      for (const stop of stops) stop();
    };
    follow();
    this._status = 'open';
    await show();
  }

  /** Published: the box starts again, so Publish doesn't post it twice (#691) */
  _published = (e: Event): void => {
    const post = e.currentTarget as (Element & { restart?: () => void }) | null;
    post?.restart?.();
  };

  /** A chat between two people: its own texts (#691) */
  get _two(): boolean {
    const conversation = this.chat?.conversation(this.conversation);
    return !!conversation && isOneToOne(conversation);
  }

  override render() {
    const { messages: m, _status: status, _two: two } = this;
    if (status === 'opening')
      return html`<p role="status">${two ? m.postsOpeningTwo : m.postsOpening}</p>`;
    if (status === 'notOpen') {
      return html`<div class="str-message str-error" part="error" role="alert">${two ? m.postsNotOpenTwo : m.postsNotOpen}</div>
        <button type="button" class="str-button str-outlined" part="button" @click=${() => void this._open()}>
          ${m.retry}
        </button>`;
    }
    return html`<p>${two ? m.postsAboutTwo : m.postsAbout}</p>
      <str-post
        .mode=${'compose'}
        .postType=${COMPOSED}
        .space=${this._space}
        @str-post-published=${this._published}
      ></str-post>
      ${this._posts.length ? this._posts.map((event) => html`<str-post .mode=${'view'} .event=${event}></str-post>`) : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-posts': StrChatPosts;
  }
}
