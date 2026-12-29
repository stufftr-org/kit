/**
 * <str-store-settings>: where the user's data is kept, for them to change (ADR-0033): the data the
 * page's packages registered, or only what is under `of` (`services/ai`, one chat), each on this
 * device or on all of theirs, shared with a group where it may be. Without `of` also the three
 * choices for everything. It asks whether to do the same here when another of their devices keeps things
 * elsewhere, and whether to remove what synced before when something stays only here. `.sync` is
 * the page's (`startEvolustrSync`) by default. Fires `str-store-change` (`{ path, data }`).
 * `.messages` (`StoreSettingsMessages`) overrides its text. Parts: `container`, `title`, `label`,
 * `hint`, `button`, `error`.
 */

import type { StoreRef } from '@stufftr/core/helpers/stores';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/segmented';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { onRunningPartsChange, runningParts } from '../browser/running';
import type { EvolustrSync } from '../evolustr/syncTypes';
import { onStoreChoicesChange, readStoreChoices } from '../storeChoices';
import { presetOf, STORE_PRESETS, type StorePresetName } from '../storePreset';
import { onStoresChange, registeredStores } from '../storeRegistry';
import {
  chooseOwnPlace,
  choosePreset,
  chooseSharing,
  followAbove,
  type StoreRow,
  storeGroups,
} from '../storeSettings';
import {
  DEFAULT_STORE_SETTINGS_MESSAGES,
  type StoreSettingsMessages,
} from './storeSettingsMessages';
import { storeSettingsStyles } from './storeSettingsStyles';

export {
  DEFAULT_STORE_SETTINGS_MESSAGES,
  type StoreSettingsMessages,
} from './storeSettingsMessages';

const isChecked = (e: Event): boolean => (e.target as HTMLInputElement).checked;

@customElement('str-store-settings')
export class StrStoreSettings extends StrElement {
  static override styles = [...strStyles, storeSettingsStyles];

  /** Only the data under this path, e.g. `services/ai`; default all */
  @property() of = '';
  /** Without the heading, inside something that has one */
  @property({ type: Boolean, attribute: 'no-heading' }) noHeading = false;
  /** The sync it asks about the user's other devices; default the page's */
  @property({ attribute: false }) sync?: EvolustrSync;
  @property({ attribute: false }) messages?: Partial<StoreSettingsMessages>;

  /** Kept only here now, and the user is asked about the synced copy */
  @state() _left?: { refs: StoreRef[]; label: string; isRemoved?: boolean };
  _stops: (() => void)[] = [];
  _stopSync?: () => void;

  get _m(): StoreSettingsMessages {
    return { ...DEFAULT_STORE_SETTINGS_MESSAGES, ...this.messages };
  }

  get _sync(): EvolustrSync | undefined {
    return this.sync ?? runningParts().sync;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const update = () => this.requestUpdate();
    this._stops = [
      onStoreChoicesChange(update),
      onStoresChange(update),
      onRunningPartsChange(() => this._follow()),
    ];
    this._follow();
  }

  override disconnectedCallback(): void {
    for (const stop of this._stops.splice(0)) stop();
    this._stopSync?.();
    super.disconnectedCallback();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('sync')) this._follow();
  }

  _follow(): void {
    this._stopSync?.();
    this._stopSync = this._sync?.subscribe(() => this.requestUpdate());
  }

  get _isSynced(): boolean {
    return this._sync?.state().state === 'ready';
  }

  _changed(refs: StoreRef[]): void {
    for (const detail of refs) {
      this.dispatchEvent(
        new CustomEvent('str-store-change', { detail, bubbles: true, composed: true })
      );
    }
  }

  _place(row: StoreRow, place: 'device' | 'private'): void {
    chooseOwnPlace(row.ref, place);
    this._left =
      place === 'device' && this._isSynced ? { refs: [row.ref], label: row.label } : undefined;
    this._changed([row.ref]);
  }

  _preset(preset: string): void {
    const chosen = STORE_PRESETS.find((name): name is StorePresetName => name === preset);
    if (!chosen) return;
    const onDevices = () =>
      storeGroups()
        .flatMap(({ rows }) => rows)
        .filter(({ places }) => places.write.includes('private'));
    const before = onDevices();
    choosePreset(chosen);
    const after = new Set(onDevices().map(({ ref }) => `${ref.path} ${ref.data}`));
    const refs = before
      .map(({ ref }) => ref)
      .filter(({ path, data }) => !after.has(`${path} ${data}`));
    this._left =
      refs.length > 0 && this._isSynced ? { refs, label: this._m.presets[chosen] } : undefined;
    this._changed(refs);
  }

  async _removeThere(): Promise<void> {
    const left = this._left;
    if (!left) return;
    for (const ref of left.refs) await this._sync?.removeSynced(ref);
    this._left = { ...left, isRemoved: true };
  }

  _button(label: string, onClick: () => unknown) {
    return html`<button type="button" class="str-button str-small" part="button" @click=${onClick}>
      ${label}
    </button>`;
  }

  /** Another of the user's devices keeps things elsewhere: the same here? */
  _renderDevices() {
    const m = this._m;
    if (this._sync?.choices() !== 'differs') return nothing;
    return html`<div class="str-message" part="hint">
      <p>${m.differs}</p>
      <div class="str-toolbar">
        ${this._button(m.join, () => this._sync?.joinChoices(true))}
        ${this._button(m.keepOwn, () => this._sync?.joinChoices(false))}
      </div>
    </div>`;
  }

  _renderLeft() {
    const m = this._m;
    const left = this._left;
    if (!left) return nothing;
    if (left.isRemoved) return html`<p class="str-message" role="status">${m.removed}</p>`;
    return html`<div class="str-message str-warning" role="status">
      <p>${m.leftBehind(left.label)}</p>
      <div class="str-toolbar">
        ${this._button(m.removeThere, () => this._removeThere())}
        ${this._button(m.leaveThere, () => {
          this._left = undefined;
        })}
      </div>
    </div>`;
  }

  _renderPresets() {
    const m = this._m;
    const now = presetOf(readStoreChoices(), registeredStores());
    const names = [...(now ? [] : (['own'] as const)), ...STORE_PRESETS];
    return html`<str-segmented
      exportparts="button, input"
      label=${m.presetsLabel}
      .options=${names.map((value) => ({ value, label: m.presets[value] }))}
      value=${now ?? 'own'}
      @str-segmented-change=${(e: CustomEvent<{ value: string }>) => this._preset(e.detail.value)}
    ></str-segmented>`;
  }

  _renderSharing(row: StoreRow) {
    const m = this._m;
    const box = (what: 'write' | 'read', label: string) =>
      html`<label class="str-checkbox" part="label">
        <input
          type="checkbox"
          aria-label=${`${row.label}: ${label}`}
          .checked=${row.places[what].includes('community')}
          @change=${(e: Event) => {
            chooseSharing(row.ref, what, isChecked(e));
            this._changed([row.ref]);
          }}
        />
        ${label}
      </label>`;
    return html`<div class="sharing">
      ${box('write', m.share)} ${row.perMember ? box('read', m.seeOthers) : nothing}
    </div>`;
  }

  _renderRow(row: StoreRow) {
    const m = this._m;
    const options = [
      { value: 'device', label: m.thisDevice },
      { value: 'private', label: m.myDevices },
    ];
    return html`<div class="row">
      <span part="label">${row.label}</span>
      <str-segmented
        exportparts="button, input"
        label=${row.label}
        .options=${options}
        value=${row.places.write.includes('private') ? 'private' : 'device'}
        @str-segmented-change=${(e: CustomEvent<{ value: string }>) =>
          this._place(row, e.detail.value === 'private' ? 'private' : 'device')}
      ></str-segmented>
      ${row.canShare ? this._renderSharing(row) : nothing}
      ${row.secret ? html`<span class="note" part="hint">${m.secret(row.readers)}</span>` : nothing}
      ${
        row.apart > 0
          ? html`<span class="note" part="hint">
              ${m.apart(row.apart)}
              <button
                type="button"
                class="str-button str-text str-small"
                part="button"
                aria-label=${`${row.label}: ${m.followAll}`}
                @click=${() => {
                  followAbove(row.ref);
                  this._changed([row.ref]);
                }}
              >
                ${m.followAll}
              </button>
            </span>`
          : nothing
      }
    </div>`;
  }

  override render() {
    const m = this._m;
    const groups = storeGroups(this.of);
    return html`<div class="body" part="container">
      ${this.noHeading ? nothing : html`<h3 class="str-title" part="title">${m.heading}</h3>`}
      <span class="note" part="hint">${m.hint}</span>
      ${this._renderDevices()}
      ${this.of === '' && groups.length > 0 ? this._renderPresets() : nothing}
      ${this._renderLeft()}
      ${groups.map(
        ({ label, rows }) => html`<fieldset>
          <legend class="str-label">${label}</legend>
          ${rows.map((row) => this._renderRow(row))}
        </fieldset>`
      )}
      ${groups.length === 0 ? html`<span class="note" part="hint">${m.nothing}</span>` : nothing}
    </div>`;
  }
}

declare global {
  interface HTMLElementEventMap {
    'str-store-change': CustomEvent<StoreRef>;
  }
  interface HTMLElementTagNameMap {
    'str-store-settings': StrStoreSettings;
  }
}
