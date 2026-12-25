/** Starting a chat: with people, a public channel, or a community */

import { listMenuSearches } from '@stufftr/plugins/menu';
import { avatar } from '@stufftr/ui/web';
import '@stufftr/plugin-profile/web/people-search';
import type { PickedPerson } from '@stufftr/plugin-profile/web/people-search';
import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/removable-chip';
import { html, nothing } from 'lit';
import type { ChatMessages } from '../chatMessages';
import { nameOf, pictureOf } from '../people';
import { startsWithPeople, transportName } from '../security';
import type { ChatTransport, TransportId } from '../types';

export interface NewChatContext {
  messages: ChatMessages;
  create: readonly string[];
  transports: readonly ChatTransport[];
  defaultTransport: TransportId | 'auto';
  error: string;
  /** The people picked so far */
  picked: readonly PickedPerson[];
  /** Offered first: the people of the user's chats */
  known: readonly string[];
  self: string;
  /** Out of the way while the chat starts: the signer may ask, and a dialog would cover it */
  hidden: boolean;
  on: {
    start: (title: string) => void;
    pick: (person: PickedPerson) => void;
    unpick: (pubkey: string) => void;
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

const shownName = ({ pubkey, profile }: PickedPerson, self: string, m: ChatMessages): string =>
  pubkey === self
    ? m.noteToSelf
    : profile?.display_name?.trim() || profile?.name?.trim() || nameOf(pubkey);

/** Who the chat is with: the people picked, and a search for more */
const peopleField = ({ messages: m, picked, known, self, on }: NewChatContext) =>
  html`<div class="str-field">
    <span class="str-label">${m.people}</span>
    ${
      picked.length > 0
        ? html`<div class="picked">
          ${picked.map((person) => {
            const name = shownName(person, self, m);
            const picture = person.profile?.picture?.startsWith('https://')
              ? person.profile.picture
              : pictureOf(person.pubkey);
            return html`<str-removable-chip
              class="person"
              label=${name}
              remove-label=${m.removePerson(name)}
              @str-remove=${() => on.unpick(person.pubkey)}
            >
              <span slot="start">${avatar(name, picture)}</span>
            </str-removable-chip>`;
          })}
        </div>`
        : nothing
    }
    <str-people-search
      .known=${known}
      selfLabel=${m.noteToSelf}
      knownLabel=${m.inYourChats}
      .exclude=${picked.map((p) => p.pubkey)}
      self=${self}
      placeholder=${m.peopleHint}
      .searches=${listMenuSearches()}
      exportparts="input, menu"
      @str-person-pick=${(e: CustomEvent<PickedPerson>) => on.pick(e.detail)}
      @str-menu-found=${() => on.close()}
    ></str-people-search>
  </div>`;

const people = (context: NewChatContext) => {
  const { messages: m, create, transports, defaultTransport, on } = context;
  return html`<form class="form" @submit=${submit((v) => on.start(v('title')))}>
    ${peopleField(context)}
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
  const parts = [
    ...(isPrivate ? [people(context)] : []),
    ...(hasInvites ? [invites(context)] : []),
    ...(canFound ? [communities(context)] : []),
    ...(create.includes('channel') ? [channels(context)] : []),
  ];
  return html`<str-dialog .open=${!hidden} heading=${m.newChat} @close=${on.close}>
    ${error ? html`<div class="str-message str-error" role="alert">${error}</div>` : nothing}
    ${parts.map((part, i) => html`${i > 0 ? html`<hr class="str-divider" />` : nothing}${part}`)}
  </str-dialog>`;
};
