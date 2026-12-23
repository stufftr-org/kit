/** The conversation's header, and the choices about its security */

import '@stufftr/ui/web/copy';
import '@stufftr/ui/web/menu-button';
import type { Action } from '@stufftr/plugins/actions';
import { html, nothing } from 'lit';
import type { OpenedConversation } from '../openConversation';
import { conversationName, conversationPicture, nameOf } from '../people';
import { isWithPeople } from '../security';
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
  nicknames?: Readonly<Record<string, string>>;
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
    rename: () => void;
    nickname?: (pubkey: string) => void;
    person?: (pubkey: string) => void;
    invite: () => void;
    switchTo: (transport: TransportId) => void;
    show: (item: Action) => void;
    leave: () => void;
  };
}

const menuItem = (label: string, run: () => void, danger = false) =>
  html`<button
    type="button"
    class="str-menu-item ${danger ? 'str-danger' : ''}"
    role="menuitem"
    @click=${run}
  >
    ${label}
  </button>`;

const muteMenuItems = (
  muted: boolean,
  m: ChatMessages,
  configure: (change: ChatSettings) => void
) =>
  muted
    ? menuItem(m.unmute, () => configure({ muted: false }))
    : html`${MUTE_CHOICES.map((seconds) =>
        menuItem(m.muteFor(m.duration(seconds)), () =>
          configure({ mutedUntil: Math.floor(Date.now() / 1000) + seconds })
        )
      )}${menuItem(m.muteForever, () => configure({ muted: true }))}`;

const headerAbout = (
  conversation: Conversation,
  settings: ChatSettings,
  muted: boolean,
  nowSec: number,
  m: ChatMessages
): string => {
  const muteLabel =
    settings.mutedUntil && settings.mutedUntil > nowSec
      ? `🔕 ${m.mutedUntil(new Date(settings.mutedUntil * 1000).toLocaleString())}`
      : muted
        ? '🔕'
        : '';
  const disappear = conversation.disappearAfter ?? settings.disappearAfter;
  return [
    muteLabel,
    conversation.community?.title ?? '',
    disappear ? `⏱ ${m.duration(disappear)}` : '',
    conversation.about ??
      (conversation.members.length > 2 ? m.members(conversation.members.length) : ''),
  ]
    .filter(Boolean)
    .join(' · ');
};

export const chatHeader = (context: HeaderContext) => {
  const { conversation, level, settings, nicknames, pubkey, messages: m, on } = context;
  const name =
    context.heading ||
    conversationName(conversation, pubkey, m.you, { title: settings.title, nicknames });
  const { pinned, archived } = settings;
  const nowSec = Math.floor(Date.now() / 1000);
  const muted = isMuted(settings, nowSec);
  const about = headerAbout(conversation, settings, muted, nowSec, m);
  const others = conversation.members.filter((member) => member !== pubkey);
  const peer = isWithPeople(conversation) && others.length === 1 ? others[0] : undefined;
  return html`<div class="header" part="header">
    <slot name="back"></slot>
    ${
      peer && on.person
        ? html`<button
            type="button"
            class="person-trigger"
            aria-label=${m.personDetails}
            @click=${() => on.person?.(peer)}
          >
            ${avatar(name, conversationPicture(conversation, pubkey))}
            <div class="names">
              <div class="name" part="title">${name}</div>
              ${about ? html`<div class="about">${about}</div>` : nothing}
            </div>
          </button>`
        : html`${avatar(name, conversationPicture(conversation, pubkey))}
            <div class="names">
              <div class="name" part="title">${name}</div>
              ${about ? html`<div class="about">${about}</div>` : nothing}
            </div>`
    }
    <span class="str-badge ${LEVEL_TONE[level]}" part="badge" title=${m.levelHints[level]}
      >${level === 'public' ? nothing : html`<span aria-hidden="true">🔒 </span>`}<span class="level-text"
        >${m.levels[level]}</span
      ></span
    >
    <str-menu-button label=${m.chatMenu}>
      ${menuItem(m.markUnread, () => on.configure({ unread: true }))}
      ${muteMenuItems(muted, m, on.configure)}
      ${menuItem(pinned ? m.unpin : m.pin, () => on.configure({ pinned: !pinned }))}
      ${menuItem(archived ? m.unarchive : m.archive, () => on.configure({ archived: !archived }))}
      ${menuItem(m.renameChat, on.rename)}
      ${peer && on.nickname ? menuItem(m.setNickname, () => on.nickname?.(peer)) : nothing}
      ${context.canInvite && !conversation.closed ? menuItem(m.addPerson, on.invite) : nothing}
      ${context.lower.length > 0 ? menuItem(m.switchDown, () => on.switchTo(context.lower[0] ?? '')) : nothing}
      ${context.items.map((i) => menuItem(i.label ?? i.id, () => on.show(i)))}
      ${menuItem(conversation.closed ? m.deleteHere : m.leave, on.leave, true)}
    </str-menu-button>
  </div>`;
};

/**
 * Someone can't use the most secure chat: invite them (copies the invitation; `invited` after it
 * was copied), or continue with less, knowing it
 */
export const securityChoice = (
  { choice }: Extract<OpenedConversation, { type: 'choose' }>,
  m: ChatMessages,
  on: { invited?: () => void; use: (transport: TransportId) => void }
) => html`<div class="choice" part="content">
  <h3 class="str-title">${m.missingTitle}</h3>
  <p>${m.missingText(choice.missing.map((p) => nameOf(p)).join(', '))}</p>
  <str-copy
    exportparts="button, button: primary"
    variant="filled"
    size="medium"
    label=${m.invite}
    text=${m.inviteText}
    .messages=${{ copied: m.invited, failed: m.copyFailed }}
    @str-copied=${(e: CustomEvent<{ ok: boolean }>) => {
      if (e.detail.ok) on.invited?.();
    }}
  ></str-copy>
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
