/**
 * @stufftr/list - <str-list-input>, the list field's input
 *
 * The signed-in user's lists to tick, with the lists to save to first (`lists` of the
 * entity manifest of `input?.saveField`, or of the post's manifest), and new lists by
 * title. Nothing is published here: the field's `list-save` action saves once the post is
 * out. Value: list addresses, and `new:<title>` for lists to create.
 */

import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type ListPreset, listWithTitle } from '../core';
import { choiceValue, fieldPresets, type ListChoice, listChoices, unsavable } from '../listField';
import { onListPublished } from '../lists';
import { listTitle, listTitles } from '../listTitles';
import { loadMyLists, type MyListsState, NOT_LOADED, shownLists } from '../myLists';
import { BOOKMARK_LISTS, type BookmarkList, type ListKind } from '../types';
import { DEFAULT_LIST_MESSAGES, type ListMessages } from './listMessages';
import { renderLoadState } from './loadState';
import { listStyles } from './styles';

@customElement('str-list-input')
export class StrListInput extends StrElement {
  static override styles = [...strStyles, listStyles];

  @property({ attribute: false }) value: unknown = null;
  @property({ attribute: false }) field: PostField | null = null;
  /** The post's manifest (set by the composers), to find `input?.saveField` */
  @property({ attribute: false }) manifest?: NostrPostManifest;
  /** Which lists: bookmarks (default) or e.g. calendars (`CALENDAR_LISTS`) */
  @property({ attribute: false }) listKind: ListKind = BOOKMARK_LISTS;
  /** The author, when the composer knows it: then the signer isn't asked */
  @property({ attribute: false }) pubkey?: string;
  /** The post's values (set by the field frame): whether what it saves has a page yet */
  @property({ attribute: false }) formData: Record<string, unknown> = {};
  @property({ type: Object }) messages: Partial<ListMessages> = {};

  @state() _my: MyListsState = NOT_LOADED;
  @state() _presets: ListPreset[] = [];
  @state() _newTitle = '';
  /** Nobody signed in yet: the signer isn't asked until someone is (#691) */
  @state() _signedOut = false;

  get _m(): ListMessages {
    return { ...DEFAULT_LIST_MESSAGES, ...this.messages };
  }

  _stopListening?: () => void;
  _stopKnown?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    // Someone signs in while the form is open: their lists load
    this._stopKnown = onKnownPublicKeyChange((pubkey) => {
      if (pubkey && this._signedOut) void this._load();
    });
    // A list saved to (the field's `list-save` after publishing): its count follows (#691)
    this._stopListening = onListPublished((list) => {
      const lists = this._my.lists;
      const { set, standard } = this.listKind;
      if (!lists || list.pubkey !== this._my.pubkey) return;
      if (list.kind !== set && list.kind !== standard) return;
      const others = lists.filter((l) => l.address !== list.address);
      this._my = { ...this._my, lists: [...others, list] };
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopListening?.();
    this._stopKnown?.();
  }

  get _shown(): BookmarkList[] {
    return shownLists(this._my, this._presets, this.listKind);
  }

  get _choices(): ListChoice[] {
    return listChoices(this.value);
  }

  override updated(changed: Map<string, unknown>): void {
    // Once the field and manifest are set: the lists for the saved field's type
    if (changed.has('field') || changed.has('manifest')) {
      void fieldPresets(this.field, this.manifest).then((presets) => {
        this._presets = presets;
      });
    }
  }

  override firstUpdated(): void {
    // After the first render, so the composer has set `pubkey` (and field, manifest)
    void this._load();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    // The composer learned the pubkey while the signer was still being asked
    if (
      changed.has('pubkey') &&
      this.pubkey &&
      this.pubkey !== this._my.pubkey &&
      this.hasUpdated
    ) {
      void this._load();
    }
  }

  /** Counts loads, so one replaced by a newer load (a retry, the composer's pubkey) is ignored */
  _loads = 0;

  _load(): Promise<void> {
    const relays = this.field?.input?.relays as string[] | undefined;
    const load = ++this._loads;
    const pubkey = this.pubkey || knownPublicKey();
    // Not signed in: no signer prompt or signer error just because a form shows (#691)
    this._signedOut = !pubkey;
    if (!pubkey) {
      this._my = NOT_LOADED;
      return Promise.resolve();
    }
    return loadMyLists(
      relays,
      this._m,
      (patch) => {
        if (load === this._loads) this._my = { ...this._my, ...patch };
      },
      pubkey,
      this.listKind
    );
  }

  _emit(choices: ListChoice[]): void {
    this.value = choices.length > 0 ? choices.map(choiceValue) : null;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: this.value },
        bubbles: true,
        composed: true,
      })
    );
  }

  _toggle(list: BookmarkList, on: boolean): void {
    const others = this._choices.filter((c) => c.address !== list.address);
    // A preset not published yet gets its title when it's created (saveToChoices)
    this._emit(on ? [...others, { address: list.address }] : others);
  }

  _addNew(e: Event): void {
    e.preventDefault();
    const title = this._newTitle.trim();
    if (!title || this._choices.some((c) => !c.address && c.title === title)) return;
    this._newTitle = '';
    // A list with that title already: tick it instead of making a second one
    const existing = listWithTitle(this._shown, title, (l) => listTitle(l, this._m));
    if (existing) {
      if (!this._choices.some((c) => c.address === existing.address)) this._toggle(existing, true);
      return;
    }
    this._emit([...this._choices, { title }]);
  }

  /** Ticked lists, and what they save has no page yet: saved only if it gets one (#691) */
  _renderNeedsPage() {
    if (!this.field || !unsavable(this.field, this.value, this.formData, this.manifest))
      return nothing;
    const saveField = this.field.input?.saveField;
    const label = this.manifest?.fields.find((f) => f.id === saveField)?.metadata?.label ?? '';
    return html`<div class="str-message str-warning" part="message">${this._m.needsPage(label)}</div>`;
  }

  override render() {
    const m = this._m;
    const chosen = new Set(this._choices.map((c) => c.address));
    const newOnes = this._choices.filter((c) => !c.address && c.title);
    const lists = this._shown;
    const titles = listTitles(lists, m);
    return html`
      ${lists.map(
        (list) => html`<label class="list-option">
          <input
            type="checkbox"
            .checked=${chosen.has(list.address)}
            @change=${(e: Event) => this._toggle(list, (e.target as HTMLInputElement).checked)}
          />
          <span>${titles.get(list.address)}</span>
          <span class="count str-badge" part="badge">${m.itemCount(list.items.length)}</span>
        </label>`
      )}
      ${newOnes.map(
        (choice) => html`<label class="list-option">
          <input
            type="checkbox"
            checked
            @change=${() => this._emit(this._choices.filter((c) => c.title !== choice.title || c.address))}
          />
          <span>${m.newListChoice(choice.title ?? '')}</span>
        </label>`
      )}
      ${
        this._signedOut
          ? html`<div class="str-hint">${m.noSigner}</div>`
          : renderLoadState(this._my, m, () => void this._load())
      }
      <form class="new-list str-toolbar" @submit=${this._addNew}>
        <input
          class="str-input"
          part="input"
          .value=${this._newTitle}
          placeholder=${m.newListPlaceholder}
          aria-label=${m.newListPlaceholder}
          @input=${(e: Event) => {
            this._newTitle = (e.target as HTMLInputElement).value;
          }}
        />
        <button type="submit" class="str-button str-small" part="button" ?disabled=${!this._newTitle.trim()}>${m.addNewList}</button>
      </form>
      ${this._renderNeedsPage()}
      ${m.fieldHint ? html`<div class="str-hint">${m.fieldHint}</div>` : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-list-input': StrListInput;
  }
}
