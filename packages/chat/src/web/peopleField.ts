/** Picking people: those picked, and a search for more by name, npub or nprofile */

import { type PersonResult, peopleSearch } from '@stufftr/plugin-profile';
import { avatar } from '@stufftr/ui/web';
import '@stufftr/ui/web/removable-chip';
import '@stufftr/ui/web/search-box';
import type { SearchPick } from '@stufftr/ui/web/search-box';
import { html, nothing } from 'lit';
import type { ChatMessages } from '../chatMessages';
import { nameOf, pictureOf } from '../people';

export interface PeopleContext {
  messages: ChatMessages;
  /** The people picked so far */
  picked: readonly PersonResult[];
  /** Offered first: the people of the user's chats */
  known: readonly string[];
  /** Offers the user themselves, as "Note to self" */
  self?: string;
  /** Not offered, e.g. a group's members */
  exclude?: readonly string[];
  /** Those of the picked who can't be added yet: marked */
  missing?: readonly string[];
  on: { pick: (person: PersonResult) => void; unpick: (pubkey: string) => void };
}

const shownName = (
  { id, profile }: PersonResult,
  self: string | undefined,
  m: ChatMessages
): string =>
  id === self ? m.noteToSelf : profile?.display_name?.trim() || profile?.name?.trim() || nameOf(id);

/** Its styles: `newChatStyles` */
export const peopleField = (context: PeopleContext) => {
  const { messages: m, picked, known, self, exclude = [], missing = [], on } = context;
  const people = peopleSearch({
    known,
    exclude: [...exclude, ...picked.map((p) => p.id)],
    label: m.people,
    selfLabel: m.noteToSelf,
    knownLabel: m.inYourChats,
    ...(self ? { self } : {}),
  });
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
              .value=${missing.includes(person.id) ? m.notYet : undefined}
              remove-label=${m.removePerson(name)}
              @str-remove=${() => on.unpick(person.id)}
            >
              <span slot="start">${avatar(name, picture)}</span>
            </str-removable-chip>`;
          })}
        </div>`
        : nothing
    }
    ${missing.length > 0 ? html`<span class="str-hint" role="status">${m.notYetHint}</span>` : nothing}
    <str-search-box
      .searches=${[people]}
      placeholder=${m.peopleHint}
      exportparts="input, menu, avatar"
      @str-search-pick=${(e: CustomEvent<SearchPick>) => on.pick(e.detail.result)}
    ></str-search-box>
  </div>`;
};
