/**
 * @stufftr/plugin-profile - <str-profile-input>
 *
 * People picker: people the user knows and follows first, then found by name (NIP-50 search
 * relays), or a pasted npub/nprofile (`peopleSearch` in a <str-search-box>); each picked person can get a role
 * (suggestions from `input?.roles`).
 * Accepts .value (Person[]) and .field (PostField).
 * Dispatches 'str-value-changed' with { detail: { value: Person[] | undefined } }.
 */

import type { PostField } from '@stufftr/plugins/types';
import { fetchProfiles, type NostrProfile } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-box';
import type { SearchPick } from '@stufftr/ui/web/search-box';
import { html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { fieldRoles, type Person, peopleOf, withoutPerson, withPerson } from '../core';
import { type PersonResult, peopleSearch } from '../peopleSearch';
import { profileName } from '../search';
import { DEFAULT_PROFILE_MESSAGES, type ProfileMessages } from './profileMessages';
import { renderPersonName } from './profileParts';
import { profileStyles } from './profileStyles';

@customElement('str-profile-input')
export class StrProfileInput extends StrElement {
  static override styles = [...strStyles, profileStyles];

  @property({ type: Array }) value?: Person[];
  @property({ type: Object }) field?: PostField;
  @property({ type: Object }) messages: Partial<ProfileMessages> = {};

  /** Profiles of picked people, by pubkey */
  @state() _profiles = new Map<string, NostrProfile>();

  get _m(): ProfileMessages {
    return { ...DEFAULT_PROFILE_MESSAGES, ...this.messages };
  }

  get _people(): Person[] {
    return peopleOf(this.value);
  }

  override updated(changed: Map<string, unknown>): void {
    if (!changed.has('value')) return;
    const missing = this._people.map((p) => p.pubkey).filter((pk) => !this._profiles.has(pk));
    if (missing.length === 0) return;
    void fetchProfiles(missing).then((found) => {
      if (found.size > 0) this._profiles = new Map([...this._profiles, ...found]);
    });
  }

  _emit(people: Person[]): void {
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: people.length > 0 ? people : undefined },
        bubbles: true,
        composed: true,
      })
    );
  }

  _pick({ id: pubkey, profile }: PersonResult): void {
    if (profile) this._profiles = new Map([...this._profiles, [pubkey, profile]]);
    this._emit(withPerson(this._people, { pubkey }));
  }

  override render() {
    const m = this._m;
    const roles = fieldRoles(this.field);
    const relays = this.field?.input?.searchRelays;
    const searchRelays = Array.isArray(relays)
      ? relays.filter((r): r is string => typeof r === 'string')
      : undefined;
    const search = peopleSearch({
      exclude: this._people.map((p) => p.pubkey),
      knownLabel: m.known,
      followsLabel: m.follows,
      ...(searchRelays ? { searchRelays } : {}),
    });
    return html`
      <div class="people">
        ${this._people.map((person) => {
          const profile = this._profiles.get(person.pubkey);
          const name = profileName(person.pubkey, profile);
          return html`
            <div class="person">
              ${renderPersonName(person.pubkey, profile)}
              <input
                class="role-input str-input"
                part="input"
                list="str-profile-roles"
                aria-label=${m.role}
                placeholder=${m.rolePlaceholder}
                .value=${person.role ?? ''}
                @change=${(e: Event) => {
                  const role = (e.target as HTMLInputElement).value.trim();
                  const { role: _old, ...rest } = person;
                  this._emit(
                    withPerson(
                      withoutPerson(this._people, person.pubkey),
                      role ? { ...rest, role } : rest
                    )
                  );
                }}
              />
              <button
                type="button"
                class="remove str-icon-button"
                part="button"
                aria-label=${m.remove(name)}
                @click=${() => this._emit(withoutPerson(this._people, person.pubkey))}
              >
                ×
              </button>
            </div>
          `;
        })}
      </div>
      <datalist id="str-profile-roles">
        ${roles.map((role) => html`<option value=${role}></option>`)}
      </datalist>
      <str-search-box
        .searches=${[search]}
        placeholder=${m.searchPlaceholder}
        .messages=${{ searching: m.searching, nothingFound: m.noResults, searchFailed: m.searchFailed }}
        exportparts="input, menu, avatar"
        @str-search-pick=${(e: CustomEvent<SearchPick>) => this._pick(e.detail.result)}
      ></str-search-box>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-profile-input': StrProfileInput;
  }
}
