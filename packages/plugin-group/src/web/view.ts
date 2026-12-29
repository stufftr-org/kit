/**
 * @stufftr/plugin-group - <str-group-view>
 *
 * A group's values, each shown by its field's own view: a table with a row per item for
 * `object[]`, label and value for `object`. Accepts .value and .field.
 */

import { cellText } from '@stufftr/manifest/groupCell';
import { type GroupRow, groupFields, groupRows, isRepeating } from '@stufftr/manifest/groupFields';
import { fieldLabel } from '@stufftr/manifest/manifest';
import { visibleManifest } from '@stufftr/manifest/visibility';
import { pluginCells } from '@stufftr/plugins/cells';
import { getField } from '@stufftr/plugins/fields';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { hiddenInRow } from '@stufftr/web/row-visibility';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { groupViewStyles } from './groupStyles';

/** Text as it is: nothing to escape outside a table in text */
const plainCells = { ...pluginCells, escape: (text: string) => text };

@customElement('str-group-view')
export class StrGroupView extends StrElement {
  static override styles = [...strStyles, groupViewStyles];

  @property({ attribute: false }) value: unknown;
  @property({ attribute: false }) field?: PostField;

  private _cell(sub: PostField, value: unknown) {
    if (value === undefined) return nothing;
    const tagName = getField(sub.uiPlugin)?.viewTagName;
    if (!tagName) return cellText(sub, value, plainCells);
    const tag = unsafeStatic(tagName);
    return staticHtml`<${tag} .value=${value} .field=${sub} .hideLabel=${true}></${tag}>`;
  }

  /** A row's fields, without those a rule or their `visible` hides in it */
  private _shown(field: PostField, row: GroupRow, at: number): Set<string> {
    const manifest = { id: field.id, version: '1', fields: [...groupFields(field)] };
    const shown = visibleManifest(manifest, row).fields;
    const hidden = new Set(hiddenInRow(this, groupFields(field), row, at));
    return new Set(
      shown.filter((f) => f.visibility?.view !== 'hidden' && !hidden.has(f.id)).map((f) => f.id)
    );
  }

  override render() {
    const { field } = this;
    if (!field) return nothing;
    const rows = groupRows(this.value).map((row, at) => ({
      row,
      shown: this._shown(field, row, at),
    }));
    // Columns at least one row has a value in
    const columns = groupFields(field).filter((sub) =>
      rows.some(({ row, shown }) => shown.has(sub.id) && row[sub.id] !== undefined)
    );
    if (columns.length === 0) return nothing;
    const cell = (sub: PostField, { row, shown }: (typeof rows)[number]) =>
      shown.has(sub.id) ? this._cell(sub, row[sub.id]) : nothing;
    if (!isRepeating(field)) {
      return html`<dl part="list">
        ${rows
          .slice(0, 1)
          .map((r) =>
            columns.map((sub) => html`<dt>${fieldLabel(sub)}</dt><dd>${cell(sub, r)}</dd>`)
          )}
      </dl>`;
    }
    return html`<div class="scroll" tabindex="0" role="region" aria-label=${fieldLabel(field)}>
      <table part="list">
        <thead>
          <tr>${columns.map((sub) => html`<th scope="col">${fieldLabel(sub)}</th>`)}</tr>
        </thead>
        <tbody>
          ${rows.map((r) => html`<tr>${columns.map((sub) => html`<td>${cell(sub, r)}</td>`)}</tr>`)}
        </tbody>
      </table>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-group-view': StrGroupView;
  }
}
