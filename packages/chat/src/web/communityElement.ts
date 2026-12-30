/**
 * <str-chat-community>: a community on a page, what `<str-chat community="…">` shows: to its members
 * its channels beside the open one, or only `channel`; to others what an invite link leads to, and
 * Join. Only the reader's click joins. The link holds a secret: it is never shown, logged or kept.
 */

import { namedRelaysOnDevice, onManifestRelaysChange } from '@stufftr/local/browser';
import { strExportParts } from '@stufftr/ui';
import { strStyles } from '@stufftr/ui/web';
import '@stufftr/web/relays-ask';
import { siteRelays } from '@stufftr/web/relays-ask';
import { css, html, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { guard } from 'lit/directives/guard.js';
import type { Chat } from '../chat';
import { communityId } from '../communities';
import { channelOf, inviteTransport, joinedChannels, rememberInvite } from '../pageCommunity';
import type { ChatTransport, Conversation } from '../types';
import { ChatElement } from './chatBase';
import './chatElement';
import { type Invite, inviteView, isInvite, joinInvite, lookUpInvite } from './invites';
import './panelElement';

/**
 * How the relays named by an invite link are used: those of a page from relays are asked about
 * (`ask`) or left out (`none`); without it they are read, as the app chose the link
 */
export type InviteRelays = 'ask' | 'none';

type Shown =
  | { type: 'loading' }
  | { type: 'member'; channels: readonly Conversation[] }
  /** Not a member, and the page has only the community's id */
  | { type: 'outside' }
  /** An invite whose relays wait for the reader's answer, or aren't read */
  | { type: 'ask'; relays: readonly string[] }
  | { type: 'unread' }
  | { type: 'invite'; invite: Invite };

@customElement('str-chat-community')
export class StrChatCommunity extends ChatElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        height: 100%;
        overflow: auto;
      }
      .note {
        display: grid;
        gap: var(--str-space-3);
        padding: var(--str-space-4);
      }
      p {
        margin: 0;
      }
    `,
  ];

  /** Its id (`concord:…`), or an invite link */
  @property({ attribute: false }) community = '';
  @property() channel?: string;
  @property() heading = '';
  @property() mode: 'read' | 'write' | 'read-write' = 'read-write';
  @property({ attribute: false }) inviteRelays?: InviteRelays;

  @state() _shown: Shown = { type: 'loading' };
  /** The channel joined just now: it opens */
  @state() _joined?: Conversation;
  /** Counts what was looked up: an older answer is dropped */
  _looks = 0;
  _unanswer?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    // Answered here, elsewhere on the page or in "On this device"
    this._unanswer = onManifestRelaysChange(() => void this._look());
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unanswer?.();
  }

  override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('community') && this.hasUpdated) this._started();
  }

  override _started(): void {
    this._shown = { type: 'loading' };
    this._joined = undefined;
    void this._look();
  }

  override _changed = () => void this._look();

  async _look(): Promise<void> {
    const { _chat: chat, community } = this;
    if (!chat) return;
    this._looks += 1;
    const look = this._looks;
    const channels = await joinedChannels(chat, community);
    if (look !== this._looks) return;
    if (channels.length > 0) {
      this._shown = { type: 'member', channels };
      return;
    }
    const transport = inviteTransport(chat, community);
    if (!transport) this._shown = { type: 'outside' };
    // Looked up once: what changes in other chats doesn't matter to it
    else if (this._shown.type !== 'invite') await this._lookUp(chat, transport);
  }

  async _lookUp(chat: Chat, transport: ChatTransport): Promise<void> {
    const { community: target } = this;
    const named = transport.inviteRelays?.(target) ?? [];
    let relays: readonly string[] | undefined;
    if (this.inviteRelays === 'none') {
      this._shown = { type: 'unread' };
      return;
    }
    if (this.inviteRelays === 'ask' && named.length > 0) {
      const { connect, ask } = namedRelaysOnDevice(named, siteRelays(this));
      if (connect.length === 0) {
        this._shown = ask.length > 0 ? { type: 'ask', relays: ask } : { type: 'unread' };
        return;
      }
      relays = connect;
    }
    const link = { type: 'notJoined', transport: transport.id, target } as const;
    this._shown = { type: 'invite', invite: link };
    const found = await lookUpInvite(chat, link, this._m, relays);
    if (chat !== this._chat || target !== this.community || this._shown.type !== 'invite') return;
    if (isInvite(found)) this._shown = { type: 'invite', invite: found };
    else {
      await rememberInvite(chat, target, found);
      await this._look();
    }
  }

  async _join(chat: Chat, invite: Invite): Promise<void> {
    if (invite.pending) return;
    const pending: Invite = { ...invite, pending: true, error: undefined };
    this._shown = { type: 'invite', invite: pending };
    const joined = await joinInvite(chat, invite);
    if (joined.success) await rememberInvite(chat, invite.target, joined.data);
    if (chat !== this._chat || invite.target !== this.community) return;
    if (joined.success) {
      this._joined = joined.data;
      await this._look();
    } else {
      const error = this._m.failed(joined.error.message);
      this._shown = { type: 'invite', invite: { ...invite, error } };
    }
  }

  override render() {
    const { _chat: chat, _shown: shown, _m: m } = this;
    if (!chat) return this._ready ? this._note(m.communitySignIn) : this._signIn();
    switch (shown.type) {
      case 'loading':
        return html`<div class="str-loading">${m.loading}</div>`;
      case 'member':
        return this._member(chat, shown.channels);
      case 'outside':
        return this._note(m.communityOutside);
      case 'unread':
        return this._note(m.inviteUnread);
      case 'ask':
        return html`<div class="note">
          <p>${m.inviteOnPage}</p>
          <str-relays-ask
            .named=${shown.relays}
            label=${m.inviteRelaysAsk}
            remember=${m.inviteRelaysRemember}
          ></str-relays-ask>
        </div>`;
      case 'invite':
        return inviteView(shown.invite, m, { join: () => void this._join(chat, shown.invite) });
    }
  }

  _note(text: string): TemplateResult {
    return html`<div class="note"><p role="status">${text}</p></div>`;
  }

  _member(chat: Chat, channels: readonly Conversation[]): TemplateResult {
    const { channel, _m: m } = this;
    const id = channels[0] && communityId(channels[0]);
    const only = channel ? channelOf(channels, channel) : undefined;
    if (channel && !only) return this._note(m.noChannel);
    if (only)
      return html`<str-chat
        exportparts=${strExportParts}
        .chat=${chat}
        .messages=${this.messages}
        .conversation=${only.id}
        .heading=${this.heading}
        .mode=${this.mode}
      ></str-chat>`;
    return html`<str-chat-panel
      exportparts=${strExportParts}
      create="none"
      .chat=${chat}
      .messages=${this.messages}
      .conversation=${this._joined?.id}
      .filter=${guard([id], () => ({ community: id }))}
      .mode=${this.mode}
    ></str-chat-panel>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-community': StrChatCommunity;
  }
}
