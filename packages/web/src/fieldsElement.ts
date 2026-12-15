/**
 * <str-post-fields>: a manifest's fields as a form, without publishing: the composer's inputs
 * (every field plugin), no submit, no sign-in. For settings and other data made with a manifest
 * (a post preset's values, the composer's options, `composerOptionsManifest`). `.value` holds what
 * was entered (set it to start from values); each change fires `change` with `{ value }` as its
 * detail. `manifest`, or `manifestRef` (an address or id, fetched). Parts: as the composer's fields.
 */

import { getActiveKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { visibleManifest } from '@stufftr/manifest/visibility';
import { isFieldReadonly } from '@stufftr/posts';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { baseStyles, NostrPostElement } from './baseComponent';
import type { FieldRenderContext } from './composerField';
import { renderFieldList } from './composerFieldList';
import { composerStyle } from './composerStyle';
import { ensurePluginsForManifest } from './pluginAutoLoad';
import { fetchManifestByATag } from './signer';

@customElement('str-post-fields')
export class NostrPostFields extends NostrPostElement {
  static styles = [baseStyles, composerStyle];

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
  @state() _expanded: Set<string> = new Set();

  get _manifest(): NostrPostManifest | undefined {
    return this.manifest ?? this._resolved;
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('manifestRef') && !this.manifest && this.manifestRef) {
      void fetchManifestByATag(this.manifestRef).then((stored) => {
        this._resolved = stored?.manifest;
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
    this.dispatchEvent(new CustomEvent('change', { detail: { value: this.value } }));
  }

  override render() {
    const whole = this._manifest;
    if (!whole) return nothing;
    const manifest = visibleManifest(whole, this.value);
    const ctx: Omit<FieldRenderContext, 'attachedByTarget'> = {
      formData: this.value,
      errors: {},
      expandedFields: this._expanded,
      manifest,
      pubkey: this.pubkey,
      activeKinds: getActiveKinds(manifest, {}),
      getFormData: () => this.value,
      isReadonly: (f) => isFieldReadonly(f, this.readonlyFields),
      onFieldChange: (id, fieldValue) => this._set(id, fieldValue),
      onToggleExpanded: (id) => {
        const next = new Set(this._expanded);
        if (!next.delete(id)) next.add(id);
        this._expanded = next;
      },
    };
    return html`<div class="fields" part="container">
      ${renderFieldList(manifest, ctx, this.excludeFields, this.value)}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-fields': NostrPostFields;
  }
}
