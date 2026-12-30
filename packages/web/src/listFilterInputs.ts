/**
 * What the reader fills in to add a filter in <str-list-filters>: whose posts or whose answers
 * (their own, those of the people they follow, somebody's or a list's), which answers, a post type.
 */

import { registeredPostTypes } from '@stufftr/manifest/registered';
import { getPublicKey, hasNostrSigner, knownPublicKey } from '@stufftr/signer';
import { html, nothing } from 'lit';
import type { ListFiltersMessages } from './listFiltersMessages';
import { GOING, statusText } from './listFilterText';

/** Whose: the reader, the people they follow, or somebody named */
const WHO = ['me', 'follows', 'other'] as const;
export type Who = (typeof WHO)[number];

/** The answers the reader can ask for */
const ANSWERS: readonly (readonly string[])[] = [GOING, ['accepted'], ['tentative']];

/** The pubkey or list `who` stands for; undefined while nobody is signed in */
export async function peopleOf(who: Who, typed: string): Promise<string | undefined> {
  if (who === 'other') return typed || undefined;
  const ask = async () => (hasNostrSigner() ? getPublicKey().catch(() => undefined) : undefined);
  const me = knownPublicKey() ?? (await ask());
  return me && (who === 'me' ? me : `3:${me}:`);
}

const select = <T extends string>(options: {
  label: string;
  value: T;
  choices: readonly (readonly [value: T, text: string])[];
  onChange: (value: T) => void;
}) => html`<select
  class="str-input"
  part="input"
  aria-label=${options.label}
  @change=${(e: Event) => options.onChange((e.target as HTMLSelectElement).value as T)}
>
  ${options.choices.map(([value, text]) => html`<option value=${value} ?selected=${value === options.value}>${text}</option>`)}
</select>`;

export const whoSelect = (who: Who, m: ListFiltersMessages, onChange: (who: Who) => void) =>
  select({
    label: m.who,
    value: who,
    choices: WHO.map((one) => [one, m.whoNames[one]] as const),
    onChange,
  });

/** Going, maybe, or both; `status` as NIP-52 has them */
export const answerSelect = (
  status: readonly string[],
  m: ListFiltersMessages,
  onChange: (status: readonly string[]) => void
) =>
  select({
    label: m.answer,
    value: status.join(),
    choices: ANSWERS.map((one) => [one.join(), statusText(one, m)] as const),
    onChange: (value) => onChange(value.split(',')),
  });

/** The app's post types, suggested while one is typed; any other by its address */
export const postTypeSuggestions = (id: string) =>
  html`<datalist id=${id}>
    ${registeredPostTypes().map(({ id: type, name }) => html`<option value=${type}>${name === type ? nothing : name}</option>`)}
  </datalist>`;
