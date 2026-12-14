/** The conversation's header, and the choices about its security */

import '@stufftr/ui/web/menu-button';
import type { Action } from '@stufftr/plugins/actions';
import { html, nothing } from 'lit';
import type { OpenedConversation } from '../openConversation';
import { conversationName, conversationPicture, nameOf } from '../people';
import { type ChatSettings, isMuted, MUTE_CHOICES } from '../settings';
import type { Conversation, SecurityLevel, TransportId } from '../types';
import type { ChatMessages } from './chatMessages';
import { avatar } from './parts';

/** "Marmot (experimental)": the transport's name, and that it's new where it is */
export const transportName = (id: TransportId, m: ChatMessages): string =>
  `${m.transports[id] ?? id}${id === 'marmot' ? ` (${m.experimental})` : ''}`;

export const LEVEL_TONE: Record<SecurityLevel, string> = {
  high: 'str-success',
  basic: 'str-info',
  public: '',
};

export interface HeaderContext {
  conversation: Conversation;
  level: SecurityLevel;
  settings: ChatSettings;
  pubkey: string;
  heading: string;
  messages: ChatMessages;
  canInvite: boolean;
  /** Less secure transports the user may switch to */
  lower: readonly TransportId[];
  /** Packages' items, e.g. Embed / Share */
  items: readonly Action[];
  on: {
    configure: (change: ChatSettings) => void;
    invite: () => void;
    switchTo: (transport: TransportId) => void;
    show: (item: Action) => void;
    leave: () => void;
  };
}

export const chatHeader = (context: HeaderContext) => {
  const { conversation, level, settings, pubkey, messages: m, on } = context;
  const name = context.heading || conversationName(conversation, pubkey, m.you);
  const item = (label: string, run: () => void, danger = false) =>
    html`<button
      type="button"
      class="str-menu-item ${danger ? 'str-danger' : ''}"
      role="menuitem"
      @click=${run}
    >
      ${label}
    </button>`;
  const { pinned, archived } = settings;
  const nowSec = Math.floor(Date.now() / 1000);
  const muted = isMuted(settings, nowSec);
  const muteLabel =
    settings.mutedUntil && settings.mutedUntil > nowSec
      ? `🔕 ${m.mutedUntil(new Date(settings.mutedUntil * 1000).toLocaleString())}`
      : muted
        ? '🔕'
        : '';
  const disappear = conversation.disappearAfter ?? settings.disappearAfter;
  const about = [
    muteLabel,
    disappear ? `⏱ ${m.duration(disappear)}` : '',
    conversation.about ??
      (conversation.members.length > 2 ? m.members(conversation.members.length) : ''),
  ]
    .filter(Boolean)
    .join(' · ');
  return html`<div class="header" part="header">
    <slot name="back"></slot>
    ${avatar(name, conversationPicture(conversation, pubkey))}
    <div class="names">
      <div class="name" part="title">${name}</div>
      ${about ? html`<div class="about">${about}</div>` : nothing}
    </div>
    <span class="str-badge ${LEVEL_TONE[level]}" part="badge" title=${m.levelHints[level]}
      >${level === 'public' ? nothing : html`<span aria-hidden="true">🔒 </span>`}<span class="level-text"
        >${m.levels[level]}</span
      ></span
    >
    <str-menu-button label=${m.chatMenu}>
      ${item(m.markUnread, () => on.configure({ unread: true }))}
      ${
        muted
          ? item(m.unmute, () => on.configure({ muted: false }))
          : html`${MUTE_CHOICES.map((seconds) =>
              item(m.muteFor(m.duration(seconds)), () =>
                on.configure({ mutedUntil: Math.floor(Date.now() / 1000) + seconds })
              )
            )}${item(m.muteForever, () => on.configure({ muted: true }))}`
      }
      ${item(pinned ? m.unpin : m.pin, () => on.configure({ pinned: !pinned }))}
      ${item(archived ? m.unarchive : m.archive, () => on.configure({ archived: !archived }))}
      ${context.canInvite ? item(m.addPerson, on.invite) : nothing}
      ${context.lower.length > 0 ? item(m.switchDown, () => on.switchTo(context.lower[0] ?? '')) : nothing}
      ${context.items.map((i) => item(i.label ?? i.id, () => on.show(i)))}
      ${item(m.leave, on.leave, true)}
    </str-menu-button>
  </div>`;
};

/** Someone can't use the most secure chat: invite them, or continue with less, knowing it */
export const securityChoice = (
  { choice }: Extract<OpenedConversation, { type: 'choose' }>,
  m: ChatMessages,
  on: { invite: () => void; use: (transport: TransportId) => void }
) => html`<div class="choice" part="content">
  <h3 class="str-title">${m.missingTitle}</h3>
  <p>${m.missingText(choice.missing.map(nameOf).join(', '))}</p>
  <button type="button" class="str-button str-filled" part="button primary" @click=${on.invite}>
    ${m.invite}
  </button>
  ${choice.alternatives.map(
    ({ id }) =>
      html`<button
          type="button"
          class="str-button str-outlined"
          part="button"
          @click=${() => on.use(id)}
        >
          ${m.continueWith(transportName(id, m))}
        </button>
        <p class="str-hint">${m.lessWarning}</p>`
  )}
</div>`;
