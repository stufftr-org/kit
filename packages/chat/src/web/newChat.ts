/** Starting a chat: with people, a public channel, or a community */

import { PEOPLE_SEARCH, type PersonResult, peopleSearch } from '@stufftr/plugin-profile';
import { listMenuSearches } from '@stufftr/plugins/menu';
import { avatar } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/removable-chip';
import '@stufftr/ui/web/search-box';
import type { SearchPick } from '@stufftr/ui/web/search-box';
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
  picked: readonly PersonResult[];
  /** Offered first: the people of the user's chats */
  known: readonly string[];
  self: string;
  /** Out of the way while the chat starts: the signer may ask, and a dialog would cover it */
  hidden: boolean;
  on: {
    start: (title: string) => void;
    pick: (person: PersonResult) => void;
    /** Something one of the page's searches found */
    found: (pick: SearchPick) => void;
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

const shownName = ({ id, profile }: PersonResult, self: string, m: ChatMessages): string =>
  id === self ? m.noteToSelf : profile?.display_name?.trim() || profile?.name?.trim() || nameOf(id);

/** Who the chat is with: the people picked, and a search for more */
const peopleField = ({ messages: m, picked, known, self, on }: NewChatContext) => {
  const people = peopleSearch({
    known,
    exclude: picked.map((p) => p.id),
    label: m.people,
    selfLabel: m.noteToSelf,
    knownLabel: m.inYourChats,
    ...(self ? { self } : {}),
  });
  const others = listMenuSearches();
  return html`<div class="str-field">
    <span class="str-label">${m.people}</span>
    ${
      picked.length > 0
        ? html`<div class="picked">
          ${picked.map((person) => {
            const name = shownName(person, self, m);
            const picture = person.picture ?? pictureOf(person.id);
            return html`<str-removable-chip
              class="person"
              label=${name}
              remove-label=${m.removePerson(name)}
              @str-remove=${() => on.unpick(person.id)}
            >
              <span slot="start">${avatar(name, picture)}</span>
            </str-removable-chip>`;
          })}
        </div>`
        : nothing
    }
    <str-search-box
      .searches=${[people, ...others]}
      placeholder=${others.length > 0 ? m.findHint(others.map((o) => o.label)) : m.peopleHint}
      exportparts="input, menu, avatar"
      @str-search-pick=${({ detail }: CustomEvent<SearchPick>) => {
        if (detail.search === PEOPLE_SEARCH) on.pick(detail.result);
        else on.found(detail);
      }}
    ></str-search-box>
  </div>`;
};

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
