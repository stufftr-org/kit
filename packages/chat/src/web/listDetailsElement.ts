/**
 * <str-chat-list-details>: "Details" of a chat or community, opened from its entry in a menu
 * (`action`: the entry's id). Fires `chat-select`, `chat-message` and `chat-left`, as the list does.
 */

import { nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { chatEntryTarget } from '../chatEntryTarget';
import { communityKey } from '../communities';
import { timeline } from '../timeline';
import type { SecurityLevel } from '../types';
import { ChatElement } from './chatBase';
import { type DetailsTarget, detailsView, showDetails } from './details';
import { selectChat } from './selectChat';

@customElement('str-chat-list-details')
export class StrChatListDetails extends ChatElement {
  /** The entry whose details open */
  @property({ attribute: false }) action?: { id: string; action: string };
  /** A less secure transport than this isn't offered */
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';
  /** Whether a chat may be continued over a less secure transport */
  @property({ attribute: 'allow-downgrade', converter: (value) => value !== 'false' })
  allowDowngrade = true;

  /** Of what the details show */
  @state() _details?: DetailsTarget;

  override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('action') && this.action) void this._show(this.action);
  }

  async _show({ id, action }: { id: string; action: string }): Promise<void> {
    if (!this._chat) await this._connect();
    const chat = this._chat;
    if (!chat) return;
    const { conversation, thread } = chatEntryTarget(id);
    if (thread) {
      // A thread's details are those of its first message
      const entry = timeline(chat.messages(conversation), chat.pubkey).find(
        (e) => e.message.id === thread
      );
      if (entry) showDetails(this, { panel: 'chat:message', conversation, entry });
      return;
    }
    if (chat.conversation(id)) {
      const item = action === 'details' ? {} : { item: action };
      showDetails(this, { panel: 'chat:conversation', conversation: id, ...item });
      return;
    }
    const channels = (await chat.list())
      .map((s) => s.conversation)
      .filter((conversation) => communityKey(conversation) === id);
    // The community goes on without a deleted channel
    const any = channels.find((c) => c.closed !== 'deleted') ?? channels[0];
    if (any) showDetails(this, { panel: 'chat:community', conversation: any.id });
  }

  override render() {
    const chat = this._chat;
    if (!chat) return nothing;
    const tell = (name: string, detail: unknown) =>
      void this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    return detailsView(this, chat, {
      open: (conversation) => selectChat(this, chat, conversation),
      left: (gone) => tell('chat-left', gone),
      jump: (conversation, message) => {
        selectChat(this, chat, conversation);
        tell('chat-message', message);
      },
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-list-details': StrChatListDetails;
  }
}
