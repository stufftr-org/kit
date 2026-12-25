/**
 * @stufftr/plugin-profile - <str-people-search>
 *
 * A field for finding one person: on focus it lists those the user knows (`known`, then their
 * follows); typing narrows them and adds people found by name (`nearPeople`, `searchProfiles`);
 * a pasted npub, nprofile or hex key is that person. Each shows what tells them apart from
 * others of the same name (NIP-05 or zap address, the start of the npub) and whether the user
 * knows or follows them. With `selfLabel`, the user is offered too, first (e.g. "Note to self").
 * ↑/↓ choose, Enter picks, Esc closes (`<str-search-list>` of `@stufftr/ui`).
 * Dispatches 'str-person-pick' with { detail: { pubkey, profile? } }, then clears itself.
 * With `searches` (`MenuSearch` of `@stufftr/plugins/menu`, e.g. for manifests) the same box finds
 * more than people; one of those picked is 'str-menu-found' (`{ search, result }`).
 * Used by <str-profile-input> and chats' "New chat".
 */

import { debounced } from '@stufftr/core/helpers/debounced';
import type { MenuResult, MenuSearch } from '@stufftr/plugins/menu';
import type { NostrProfile } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-list';
import type { SearchListItem, SearchListPick } from '@stufftr/ui/web/search-list';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { personFromText } from '../core';
import { mergePeople, nearPeople } from '../people';
import { type FoundProfile, personDetail, profileName, searchProfiles } from '../search';
import { DEFAULT_PROFILE_MESSAGES, type ProfileMessages } from './profileMessages';
import { renderAvatar } from './profileParts';
import { profileStyles } from './profileStyles';

/** Wait this long after typing before searching by name */
const SEARCH_DELAY_MS = 350;
const SHOWN = 12;
/** Of each other search */
const SHOWN_OTHERS = 5;

/** Something another search found, and which one */
interface Other {
  search: MenuSearch;
  result: MenuResult;
}

const otherId = ({ search, result }: Other): string => `${search.id} ${result.id}`;

/** What 'str-person-pick' carries */
export interface PickedPerson {
  pubkey: string;
  profile?: NostrProfile;
}

@customElement('str-people-search')
export class StrPeopleSearch extends StrElement {
  static override styles = [...strStyles, profileStyles];

  /** Pubkeys listed first, most relevant first (e.g. those the user chats with) */
  @property({ attribute: false }) known: readonly string[] = [];
  /** Pubkeys not offered (e.g. those already picked) */
  @property({ attribute: false }) exclude: readonly string[] = [];
  /** Whose follows are listed; default: the signed-in user, if the app knows them */
  @property() self?: string;
  /** Relays for the search by name (NIP-50) */
  @property({ attribute: false }) searchRelays?: string[];
  /** What the box finds besides people */
  @property({ attribute: false }) searches: readonly MenuSearch[] = [];
  @property({ attribute: false }) messages: Partial<ProfileMessages> = {};
  @property() placeholder?: string;
  /** Offer the user themselves (`self`), first, under this name (e.g. "Note to self") */
  @property() selfLabel?: string;
  /** How the people of `known` are marked; default `messages.known` */
  @property() knownLabel?: string;

  @state() _query = '';
  @state() _open = false;
  @state() _near: FoundProfile[] = [];
  @state() _found: FoundProfile[] = [];
  @state() _others: readonly Other[] = [];
  @state() _searching = false;
  @state() _error = '';

  _searchSoon = debounced((text: string, lookup: number) => {
    void this._search(text, lookup);
    for (const search of this.searches) void this._searchOther(search, text, lookup);
  }, SEARCH_DELAY_MS);
  /** Counts lookups, so an older, slower one doesn't replace a newer one's results */
  _lookups = 0;

  get _m(): ProfileMessages {
    return { ...DEFAULT_PROFILE_MESSAGES, ...this.messages };
  }

  /** The user, offered as `selfLabel`, when what's typed is in it */
  get _selfItem(): FoundProfile[] {
    const { self, selfLabel } = this;
    const text = this._query.trim().toLowerCase();
    if (!self || !selfLabel || (text && !selfLabel.toLowerCase().includes(text))) return [];
    return [{ pubkey: self, profile: {} }];
  }

  get _items(): FoundProfile[] {
    const excluded = new Set(this.exclude);
    return mergePeople(this._selfItem, this._near, this._found)
      .filter((p) => !excluded.has(p.pubkey))
      .slice(0, SHOWN);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._searchSoon.cancel();
  }

  _pick(person: PickedPerson): void {
    this.dispatchEvent(
      new CustomEvent<PickedPerson>('str-person-pick', {
        detail: person,
        bubbles: true,
        composed: true,
      })
    );
    this._clear();
  }

  _clear(): void {
    this._query = '';
    this._found = [];
    void this._lookUp('');
  }

  async _lookUp(text: string): Promise<void> {
    const lookup = ++this._lookups;
    this._searchSoon.cancel();
    this._error = '';
    this._found = [];
    this._others = [];
    // The search by name doesn't wait for the people the user knows
    const searching = text.trim().length >= 2;
    this._searching = searching;
    if (searching) this._searchSoon(text, lookup);
    const sources = { known: this.known, ...(this.self ? { self: this.self } : {}) };
    const near = await nearPeople(text, { ...sources, limit: SHOWN + this.exclude.length });
    if (lookup === this._lookups) this._near = near;
  }

  async _search(text: string, lookup: number): Promise<void> {
    try {
      // Shown as each relay answers
      const onFound = (found: FoundProfile[]) => {
        if (lookup === this._lookups) this._found = found;
      };
      const found = await searchProfiles(text, {
        ...(this.searchRelays ? { relays: this.searchRelays } : {}),
        onFound,
      });
      if (lookup === this._lookups) this._found = found;
    } catch (error) {
      if (lookup === this._lookups) {
        this._error = this._m.searchFailed(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (lookup === this._lookups) this._searching = false;
    }
  }

  /** One that fails finds nothing: the others and the people still show */
  async _searchOther(search: MenuSearch, text: string, lookup: number): Promise<void> {
    const found = await search.search(text).catch(() => []);
    if (lookup !== this._lookups) return;
    const others = found.slice(0, SHOWN_OTHERS).map((result) => ({ search, result }));
    this._others = [...this._others, ...others];
  }

  _onInput(text: string): void {
    this._query = text;
    this._open = true;
    const pasted = personFromText(text);
    if (pasted) {
      this._pick({ pubkey: pasted.pubkey });
      return;
    }
    void this._lookUp(text);
  }

  _onFocus(): void {
    this._open = true;
    void this._lookUp(this._query);
  }

  /** ↑/↓ open the list again after Esc; the open list handles its keys itself */
  _onKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || this._open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this._open = true;
    }
  }

  _note(text: string) {
    return html`<div class="note">${text}</div>`;
  }

  _row({ pubkey, profile, relation }: FoundProfile): SearchListItem {
    const m = this._m;
    const isSelf = pubkey === this.self && !!this.selfLabel;
    const mark = isSelf
      ? ''
      : relation === 'known'
        ? (this.knownLabel ?? m.known)
        : relation === 'follows'
          ? m.follows
          : '';
    const name = isSelf ? (this.selfLabel ?? '') : profileName(pubkey, profile);
    return {
      id: pubkey,
      label: name,
      content: html`${renderAvatar(profile)}
        <span class="who">
          <span class="name">${name}</span>
          ${isSelf ? nothing : html`<span class="detail">${personDetail(pubkey, profile)}</span>`}
        </span>
        ${mark ? html`<span class="mark">${mark}</span>` : nothing}`,
    };
  }

  _otherRow(other: Other): SearchListItem {
    const { search, result } = other;
    return {
      id: otherId(other),
      label: result.label,
      content: html`${renderAvatar({ name: result.label, picture: result.picture })}
        <span class="who">
          <span class="name">${result.label}</span>
          ${result.note ? html`<span class="detail">${result.note}</span>` : nothing}
        </span>
        <span class="mark">${search.label}</span>`,
    };
  }

  /** Searching, a failed search, or nobody found, under the people found so far */
  _status() {
    const m = this._m;
    if (this._error) return this._note(this._error);
    if (this._searching) return this._note(m.searching);
    if (this._items.length + this._others.length === 0 && this._query.trim().length >= 2)
      return this._note(this.searches.length > 0 ? m.nothingFound : m.noResults);
    return nothing;
  }

  _onPick(e: CustomEvent<SearchListPick>): void {
    const person = this._items.find((p) => p.pubkey === e.detail.item.id);
    if (person) this._pick({ pubkey: person.pubkey, profile: person.profile });
    const other = this._others.find((o) => otherId(o) === e.detail.item.id);
    if (!other) return;
    const detail = { search: other.search.id, result: other.result };
    this.dispatchEvent(
      new CustomEvent('str-menu-found', { detail, bubbles: true, composed: true })
    );
    this._clear();
  }

  override render() {
    const label =
      this.searches.length > 0
        ? this._m.searchWith(this.searches.map((search) => search.label))
        : (this.placeholder ?? this._m.searchPlaceholder);
    return html`<div class="search">
      <input
        class="str-input"
        part="input"
        id="search"
        type="search"
        autocomplete="off"
        placeholder=${label}
        aria-label=${label}
        .value=${live(this._query)}
        @input=${(e: Event) => this._onInput((e.target as HTMLInputElement).value)}
        @focus=${() => this._onFocus()}
        @blur=${() => {
          this._open = false;
        }}
        @keydown=${(e: KeyboardEvent) => this._onKey(e)}
      />
      <str-search-list
        class="results str-menu"
        part="menu"
        for="search"
        option-class="result str-menu-item"
        ?open=${this._open}
        .items=${[
          ...this._items.map((person) => this._row(person)),
          ...this._others.map((other) => this._otherRow(other)),
        ]}
        .below=${this._status()}
        @str-search-list-pick=${this._onPick}
        @str-search-list-close=${() => {
          this._open = false;
        }}
      ></str-search-list>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-people-search': StrPeopleSearch;
  }
}
