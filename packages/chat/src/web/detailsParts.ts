/** Rows and lists of `<str-chat-details>` */

import { avatar } from '@stufftr/ui/web';
import '@stufftr/ui/web/section';
import { html, nothing, type TemplateResult } from 'lit';
import type { Chat } from '../chat';
import { type MuteChoice, muteChange, muteChoiceOf, muteChoices } from '../chatDetails';
import type { ChatMessages } from '../chatMessages';
import { nameOf, pictureOf } from '../people';
import { transportName } from '../security';
import type { ChatSettings } from '../settings';
import type { ChatTransport } from '../types';
import { LEVEL_TONE } from './chatHeader';

export interface DetailsRow {
  label: string;
  run: () => void;
  /** What it is set to now */
  value?: string;
  isDanger?: boolean;
  isDisabled?: boolean;
}

export const detailsRow = ({ label, run, value, isDanger, isDisabled }: DetailsRow) =>
  html`<button
    type="button"
    class="str-list-item ${isDanger ? 'danger' : ''}"
    part="card"
    ?disabled=${isDisabled}
    @click=${run}
  >
    <span class="label">${label}</span>
    ${value ? html`<span class="value">${value}</span>` : nothing}
  </button>`;

export const detailsTop = (name: string, picture: string | undefined, about?: string) =>
  html`<div class="top">
    ${avatar(name, picture)}
    <div class="names">
      <div class="name">${name}</div>
      ${about ? html`<div class="str-hint">${about}</div>` : nothing}
    </div>
  </div>`;

export const personRow = (chat: Chat, pubkey: string, m: ChatMessages, open: () => void) => {
  const name = nameOf(pubkey, chat.nicknames());
  return html`<button type="button" class="str-list-item" part="card" @click=${open}>
    ${avatar(name, pictureOf(pubkey))}
    <span class="label">${name}${pubkey === chat.pubkey ? ` (${m.you})` : ''}</span>
  </button>`;
};

/** How many people show before "Show all" */
const FEW = 5;

export const peopleSection = (
  {
    chat,
    members,
    messages: m,
    isAll,
  }: {
    chat: Chat;
    members: readonly string[];
    messages: ChatMessages;
    isAll: boolean;
  },
  on: { person: (pubkey: string) => void; all: () => void; add?: (() => void) | undefined }
): TemplateResult | typeof nothing => {
  if (members.length === 0) return nothing;
  // One more is no longer than the row that would show it
  const shown = isAll || members.length <= FEW + 1 ? members : members.slice(0, FEW);
  return html`<str-section label=${members.length > 2 ? m.members(members.length) : m.people}>
    <div>
      ${shown.map((pubkey) => personRow(chat, pubkey, m, () => on.person(pubkey)))}
      ${shown.length < members.length ? detailsRow({ label: m.showAll(members.length), run: on.all }) : nothing}
      ${on.add ? detailsRow({ label: m.addPerson, run: on.add }) : nothing}
    </div>
  </str-section>`;
};

export const protocolSection = (
  { id, level }: Pick<ChatTransport, 'id' | 'level'>,
  m: ChatMessages,
  row: TemplateResult | typeof nothing = nothing
) => html`<str-section label=${m.protocol}>
  <div>
    ${transportName(id, m)}
    <span class="str-badge ${LEVEL_TONE[level]}" part="badge">${m.levels[level]}</span>
    <div class="str-hint">${m.levelHints[level]}</div>
    ${row}
  </div>
</str-section>`;

const muteLabel = (choice: MuteChoice, settings: ChatSettings, m: ChatMessages): string => {
  if (choice === 'off') return m.notificationsOn;
  if (choice === 'forever') return m.muteForever;
  return choice === 'until'
    ? m.mutedUntil(new Date((settings.mutedUntil ?? 0) * 1000).toLocaleString())
    : m.muteFor(m.duration(choice));
};

export const muteField = (
  settings: ChatSettings,
  m: ChatMessages,
  configure: (change: ChatSettings) => void
) => {
  const choices = muteChoices(settings);
  const chosen = muteChoiceOf(settings);
  return html`<label class="str-field">
    <span class="str-label">${m.notifications}</span>
    <select
      class="str-input"
      part="input"
      @change=${(e: Event) => {
        const choice = choices[(e.target as HTMLSelectElement).selectedIndex];
        const change = choice === undefined ? undefined : muteChange(choice);
        if (change) configure(change);
      }}
    >
      ${choices.map(
        (choice) =>
          html`<option .selected=${choice === chosen}>${muteLabel(choice, settings, m)}</option>`
      )}
    </select>
  </label>`;
};
