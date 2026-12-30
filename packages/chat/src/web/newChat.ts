/** Starting a chat: with people, a public channel, or a community */

import '@stufftr/plugin-qr/web';
import '@stufftr/ui/web/copy';
import '@stufftr/ui/web/dialog';
import type { PersonResult } from '@stufftr/plugin-profile';
import { html, nothing } from 'lit';
import { personChatLink } from '../browser/address';
import type { Chat } from '../chat';
import type { ChatMessages } from '../chatMessages';
import { startsWithPeople, transportName } from '../security';
import type { ChatTransport, TransportId } from '../types';
import { tabNotices } from './tabNotice';
import './peopleElement';

export interface NewChatContext {
  chat: Chat;
  messages: ChatMessages;
  /** Who it starts with */
  picked: readonly PersonResult[];
  create: readonly string[];
  transports: readonly ChatTransport[];
  defaultTransport: TransportId | 'auto';
  error: string;
  /** Out of the way while the chat starts: the signer may ask, and a dialog would cover it */
  hidden: boolean;
  on: {
    people: (pubkeys: string[]) => void;
    start: (title: string) => void;
    channel: (title: string, about: string) => void;
    community: (title: string, about: string) => void;
    open: (target: string) => void;
    prefer: (transport: TransportId | 'auto') => void;
    close: () => void;
  };
}

const submit = (run: (values: (name: string) => string) => void) => (e: SubmitEvent) => {
  e.preventDefault();
  const data = new FormData(e.target as HTMLFormElement);
  run((name) => String(data.get(name) ?? '').trim());
};

const field = (name: string, label: string, hint = '', required = false) =>
  html`<label class="str-field">
    <span class="str-label">${label}</span>
    <input class="str-input" part="input" name=${name} ?required=${required} />
    ${hint ? html`<span class="str-hint">${hint}</span>` : nothing}
  </label>`;

const button = (label: string) =>
  html`<button type="submit" class="str-button str-filled" part="button primary">${label}</button>`;

const people = (context: NewChatContext) => {
  const { messages: m, create, transports, defaultTransport, on } = context;
  return html`<form class="form" @submit=${submit((v) => on.start(v('title')))}>
    <str-chat-people
      exportparts="input, menu, avatar"
      .chat=${context.chat}
      .messages=${m}
      .picked=${context.picked}
      @chat-people=${(e: CustomEvent<string[]>) => on.people(e.detail)}
    ></str-chat-people>
    ${create.includes('group') ? field('title', m.groupTitle) : nothing}
    <label class="str-field">
      <span class="str-label">${m.defaultTransport}</span>
      <select
        class="str-input"
        part="input"
        @change=${(e: Event) => on.prefer((e.target as HTMLSelectElement).value)}
      >
        <option value="auto" ?selected=${defaultTransport === 'auto'}>${m.automatic}</option>
        ${transports.filter(startsWithPeople).map(
          (t) =>
            html`<option value=${t.id} ?selected=${defaultTransport === t.id}>
                ${transportName(t.id, m)}
              </option>`
        )}
      </select>
    </label>
    ${button(m.create)}
  </form>`;
};

/** For somebody next to the user, or outside Nostr: a link that starts a chat with the user */
const ownLink = ({ messages: m }: NewChatContext, link: string) => html`<div class="form">
  <p class="str-hint">${m.myChatLink}</p>
  <str-copy
    variant="tonal"
    label=${m.copyLink}
    text=${link}
    .messages=${{ copied: m.copied, failed: m.copyFailed }}
  ></str-copy>
  <details>
    <summary>${m.showQr}</summary>
    <str-qr text=${link} .showText=${false} .showLink=${false}></str-qr>
  </details>
</div>`;

/** Where a new community is made */
export const communityTransport = (
  transports: readonly ChatTransport[]
): ChatTransport | undefined => transports.find((t) => t.capabilities.create.includes('community'));

const communities = ({ messages: m, on }: NewChatContext) =>
  html`<form class="form" @submit=${submit((v) => on.community(v('title'), v('about')))}>
    ${field('title', m.newCommunity, '', true)} ${field('about', m.about)} ${button(m.newCommunity)}
  </form>`;

const channels = ({ messages: m, on }: NewChatContext) =>
  html`<form class="form" @submit=${submit((v) => on.open(v('target')))}>
      ${field('target', m.openChannel, m.channelHint, true)} ${button(m.openChannel)}
    </form>
    <hr class="str-divider" />
    <form class="form" @submit=${submit((v) => on.channel(v('title'), v('about')))}>
      ${field('title', m.newChannel, '', true)} ${field('about', m.about)} ${button(m.newChannel)}
    </form>`;

const invites = ({ messages: m, on }: NewChatContext) =>
  html`<form class="form" @submit=${submit((v) => on.open(v('target')))}>
    ${field('target', m.openInvite, m.openInviteHint, true)} ${button(m.openInvite)}
  </form>`;

export const newChatDialog = (context: NewChatContext) => {
  const { messages: m, create, error, hidden, on } = context;
  const hasInvites = context.transports.some((t) => t.opens);
  const isPrivate = create.includes('dm') || create.includes('group');
  const canFound = create.includes('community') && !!communityTransport(context.transports);
  const link = isPrivate ? personChatLink(context.chat.pubkey) : undefined;
  const parts = [
    ...(isPrivate ? [people(context)] : []),
    ...(link ? [ownLink(context, link)] : []),
    ...(hasInvites ? [invites(context)] : []),
    ...(canFound ? [communities(context)] : []),
    ...(create.includes('channel') ? [channels(context)] : []),
  ];
  return html`<str-dialog .open=${!hidden} heading=${m.newChat} @close=${on.close}>
    ${tabNotices(context.chat, m)}
    ${error ? html`<div class="str-message str-error" role="alert">${error}</div>` : nothing}
    ${parts.map((part, i) => html`${i > 0 ? html`<hr class="str-divider" />` : nothing}${part}`)}
  </str-dialog>`;
};
