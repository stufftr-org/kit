/** The conversation's header, and the choices about its security */

import '@stufftr/ui/web/copy';
import '@stufftr/ui/web/menu-button';
import { html, nothing } from 'lit';
import type { ChatMessages } from '../chatMessages';
import type { OpenedConversation } from '../openConversation';
import { conversationName, conversationPicture, nameOf } from '../people';
import { type ChatSettings, isMuted } from '../settings';
import type { Conversation, SecurityLevel, TransportId } from '../types';
import { avatar } from './parts';

const isNew = (id: TransportId): boolean => id === 'marmot' || id === 'concord';

/** "Marmot (experimental)": the transport's name, and that it's new where it is */
export const transportName = (id: TransportId, m: ChatMessages): string =>
  `${m.transports[id] ?? id}${isNew(id) ? ` (${m.experimental})` : ''}`;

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
  on: {
    search: () => void;
    markUnread: () => void;
    details: () => void;
  };
}

const menuItem = (label: string, run: () => void) =>
  html`<button
    type="button"
    class="str-menu-item"
    role="menuitem"
    @click=${run}
  >
    ${label}
  </button>`;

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
  const nowSec = Math.floor(Date.now() / 1000);
  const muted = isMuted(settings, nowSec);
  const about = headerAbout(conversation, settings, muted, nowSec, m);
  return html`<div class="header" part="header">
    <slot name="back"></slot>
    <button
      type="button"
      class="details-trigger"
      title=${m.showDetails}
      aria-label=${`${name}: ${m.showDetails}`}
      @click=${on.details}
    >
      ${avatar(name, conversationPicture(conversation, pubkey))}
      <div class="names">
        <div class="name" part="title">${name}</div>
        ${about ? html`<div class="about">${about}</div>` : nothing}
      </div>
    </button>
    <span class="str-badge ${LEVEL_TONE[level]}" part="badge" title=${m.levelHints[level]}
      >${level === 'public' ? nothing : html`<span aria-hidden="true">🔒 </span>`}<span class="level-text"
        >${m.levels[level]}</span
      ></span
    >
    <str-menu-button label=${m.chatMenu}>
      ${menuItem(m.searchChat, on.search)} ${menuItem(m.markUnread, on.markUnread)}
      ${menuItem(m.showDetails, on.details)}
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
