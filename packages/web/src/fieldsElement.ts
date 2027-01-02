/**
 * <str-post-fields>: a manifest's fields as a form, without publishing: each field in a field
 * frame (`<str-field-frame>`, as a post draws it: every field plugin, attached fields as the
 * toolbar of their text), no submit, no sign-in. For settings and other data made with a manifest
 * (a post preset's values, a post's options, a group's rows). `.value` holds what was entered
 * (set it to start from values); each change fires `change` with `{ value }` as its detail.
 * `manifest`, or `manifestRef` (an address or id, fetched). Parts: as the field frame's.
 */

import { getActiveKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { fieldDefault } from '@stufftr/manifest/valueSchema';
import { visibleManifest } from '@stufftr/manifest/visibility';
import { isFieldExcluded } from '@stufftr/posts';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { baseStyles, NostrPostElement } from './baseComponent';
import './render/fieldFrame';
import { ensurePluginsForManifest } from './pluginAutoLoad';
import { fetchManifestByATag } from './signer';

@customElement('str-post-fields')
export class NostrPostFields extends NostrPostElement {
  static override styles = [
    baseStyles,
    css`
      .fields {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-4);
      }
    `,
  ];

  @property({ type: Object }) manifest?: NostrPostManifest;
  /** A published manifest's address (`30078:…`) or id, when `manifest` isn't given */
  @property({ type: String, attribute: 'manifest-ref' }) manifestRef?: string;
  /** What was entered, by field id */
  @property({ attribute: false }) value: Record<string, unknown> = {};
  @property({ type: Array, attribute: 'readonly-fields' }) readonlyFields?: string[];
  @property({ type: Array, attribute: 'exclude-fields' }) excludeFields?: string[];

  /** The author, for inputs that use the user's data */
  @property() pubkey?: string;

  @state() _resolved?: NostrPostManifest;

  /**
   * Fields the user cleared: shown empty, not as their default again (review 6471350205);
   * forgotten when the app gives other values
   */
  _cleared = new Set<string>();
  _given?: Record<string, unknown>;

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('value') && this.value !== this._given) this._cleared.clear();
  }

  /** A field's value as drawn: its own, else its default unless the user cleared it */
  _shownValue(field: PostField): unknown {
    if (this._cleared.has(field.id)) return this.value[field.id];
    return this.value[field.id] ?? fieldDefault(field);
  }

  get _manifest(): NostrPostManifest | undefined {
    return this.manifest ?? this._resolved;
  }

  /** The post type its fields are in, as a field frame reads it (`fieldPost`) */
  get postManifest(): NostrPostManifest | undefined {
    const manifest = this._manifest;
    return manifest ? visibleManifest(manifest, this.value) : undefined;
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('manifestRef') && !this.manifest && this.manifestRef) {
      const ref = this.manifestRef;
      void fetchManifestByATag(ref).then((stored) => {
        if (ref === this.manifestRef) this._resolved = stored?.manifest;
      });
    }
    if (changed.has('manifest') || changed.has('_resolved')) {
      const manifest = this._manifest;
      if (manifest) void ensurePluginsForManifest(manifest).then(() => this.requestUpdate());
    }
  }

  _set(fieldId: string, fieldValue: unknown): void {
    const { [fieldId]: _previous, ...rest } = this.value;
    this.value = fieldValue === undefined ? rest : { ...rest, [fieldId]: fieldValue };
    this._given = this.value;
    if (fieldValue === undefined) this._cleared.add(fieldId);
    else this._cleared.delete(fieldId);
    this.dispatchEvent(new CustomEvent('change', { detail: { value: this.value } }));
  }

  /** Not drawn: another format's, hidden while editing, or excluded */
  _leftOut(field: PostField, kinds: readonly number[]): boolean {
    return (
      (kinds.length > 0 && !field.mapTo.some((target) => kinds.includes(target.kind))) ||
      field.visibility?.edit === 'hidden' ||
      isFieldExcluded(field, this.excludeFields)
    );
  }

  override render() {
    const manifest = this.postManifest;
    if (!manifest) return nothing;
    const kinds = getActiveKinds(manifest, {});
    const fields = manifest.fields.filter((field) => !this._leftOut(field, kinds));
    return html`<div class="fields" part="container">
      ${repeat(
        fields,
        (field) => field.id,
        (field) => html`<str-field-frame
          .field=${field}
          .value=${this._shownValue(field)}
          .mode=${'edit'}
          exportparts="label, hint, input, error, toolbar, button"
          @str-value-changed=${(e: CustomEvent<{ value: unknown }>) => this._set(field.id, e.detail.value)}
        ></str-field-frame>`
      )}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-fields': NostrPostFields;
  }
}
