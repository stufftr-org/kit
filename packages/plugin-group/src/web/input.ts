/**
 * @stufftr/plugin-group - <str-group-input>
 *
 * A group's fields as a form (<str-post-fields>): once for `object`, a card per row with buttons to
 * add, move and remove for `object[]`. Accepts .value, .field, .formData (what the fields'
 * visibility rules read besides the row), .activeKinds, .pubkey and .messages. Dispatches
 * 'str-value-changed' with { detail: { value } }.
 */

import { type GroupRow, groupFields, groupManifest } from '@stufftr/manifest/groupFields';
import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { visibleManifest } from '@stufftr/manifest/visibility';
import type { PostField } from '@stufftr/plugins/types';
import { strExportParts } from '@stufftr/ui';
import { icon, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/reorder';
import '@stufftr/web/fields';
import { isRepeating } from '@stufftr/manifest/groupFields';
import { hiddenInRow } from '@stufftr/web/row-visibility';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { canAddRow, moved, newRow, shownRows, valueOfRows } from '../rows';
import { DEFAULT_GROUP_MESSAGES, type GroupMessages } from './groupMessages';
import { groupInputStyles } from './groupStyles';
import { combineIssues, FIELD_ISSUES_EVENT, type RowIssues } from './rowIssues';

@customElement('str-group-input')
export class StrGroupInput extends StrElement {
  static override styles = [...strStyles, groupInputStyles];

  @property({ attribute: false }) value: unknown;
  @property({ attribute: false }) field?: PostField;
  @property({ attribute: false }) formData: Record<string, unknown> = {};
  /** The kinds the selected publish format writes: only their fields show */
  @property({ attribute: false }) activeKinds: number[] = [];
  @property() pubkey?: string;
  @property({ attribute: false }) messages?: Partial<GroupMessages>;

  // A key per row, so a moved row keeps its inputs' state (an open search, an upload)
  private _keys: readonly number[] = [];
  private _lastKey = 0;
  // The row's manifest, kept while the field and kinds stay: its inputs compare by identity
  private _made?: { field: PostField; kinds: string; manifest: NostrPostManifest };

  private _manifest(field: PostField): NostrPostManifest {
    const kinds = this.activeKinds.join();
    if (this._made?.field !== field || this._made.kinds !== kinds) {
      this._made = { field, kinds, manifest: groupManifest(field, this.activeKinds) };
    }
    return this._made.manifest;
  }

  private _keysFor(count: number): readonly number[] {
    while (this._keys.length < count) this._keys = [...this._keys, ++this._lastKey];
    this._keys = this._keys.slice(0, count);
    return this._keys;
  }

  private _emit(field: PostField, rows: readonly GroupRow[]): void {
    this.value = valueOfRows(field, rows);
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: this.value },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _move(field: PostField, rows: GroupRow[], from: number, to: number): void {
    this._keys = moved(this._keys, from, to);
    this._emit(field, moved(rows, from, to));
  }

  private _remove(field: PostField, rows: GroupRow[], at: number): void {
    this._keys = this._keys.filter((_, i) => i !== at);
    this._emit(
      field,
      rows.filter((_, i) => i !== at)
    );
  }

  private _renderHeader(field: PostField, rows: GroupRow[], at: number, m: GroupMessages) {
    const title = m.row(fieldLabel(field), at + 1);
    return html`<div class="row-header" part="header">
      <span class="row-title">${title}</span>
      <str-reorder
        exportparts="button"
        item=${title}
        ?first=${at === 0}
        ?last=${at === rows.length - 1}
        .messages=${{ moveUp: m.moveUp, moveDown: m.moveDown, remove: m.remove }}
        @str-move=${(e: CustomEvent<{ by: -1 | 1 }>) => this._move(field, rows, at, at + e.detail.by)}
        @str-remove=${() => this._remove(field, rows, at)}
      ></str-reorder>
    </div>`;
  }

  private _renderRow(field: PostField, rows: GroupRow[], at: number, m: GroupMessages) {
    const row = rows[at] ?? {};
    const several = isRepeating(field);
    const title = several ? m.row(fieldLabel(field), at + 1) : fieldLabel(field);
    return html`<div class="row str-card str-outlined" part="card" role="group" aria-label=${title}>
      ${several ? this._renderHeader(field, rows, at, m) : nothing}
      <str-post-fields
        exportparts=${strExportParts}
        .manifest=${visibleManifest(this._manifest(field), { ...this.formData, ...row })}
        .excludeFields=${hiddenInRow(this, groupFields(field), row, at, this.formData)}
        .value=${row}
        .pubkey=${this.pubkey}
        @change=${(e: CustomEvent<{ value: GroupRow } | undefined>) => {
          const next = e.detail?.value;
          if (next)
            this._emit(
              field,
              rows.map((r, i) => (i === at ? next : r))
            );
        }}
      ></str-post-fields>
    </div>`;
  }

  /** The latest issues of each input in the rows */
  _issues = new Map<EventTarget, RowIssues>();

  /** An input's issues: kept, and passed on together with the other inputs' (`combineIssues`) */
  _fieldIssues(e: Event): void {
    const from = e.composedPath()[0];
    if (!from) return;
    e.stopPropagation();
    const detail = combineIssues(this._issues, from, (e as CustomEvent).detail);
    this.dispatchEvent(
      new CustomEvent(FIELD_ISSUES_EVENT, { detail, bubbles: true, composed: true })
    );
  }

  override render() {
    const { field } = this;
    if (!field) return nothing;
    const m = { ...DEFAULT_GROUP_MESSAGES, ...this.messages };
    const rows = shownRows(field, this.value);
    const keys = this._keysFor(rows.length);
    // The fields' own events stay inside: the group's value is the whole
    return html`
      <div
        class="rows"
        part="container"
        @str-value-changed=${(e: Event) => e.stopPropagation()}
        @str-field-issues=${(e: Event) => this._fieldIssues(e)}
      >
        ${repeat(
          keys,
          (key) => key,
          (_, at) => this._renderRow(field, rows, at, m)
        )}
        ${
          canAddRow(field, rows.length)
            ? html`<button
                type="button"
                class="add str-button str-outlined"
                part="button"
                @click=${() => this._emit(field, [...rows, newRow(field)])}
              >${icon('add')} ${m.add(fieldLabel(field))}</button>`
            : nothing
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-group-input': StrGroupInput;
  }
}
