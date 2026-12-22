/**
 * <str-spec-input> and <str-spec-view>: the `spec` field (#560). The input is `<str-spec-editor>`
 * on the manifest the body makes with the post's other values (`.formData`: `extends` draws the
 * inherited elements, written only as changes); each change fires `str-value-changed` with the
 * body. The view is the elements as a read-only tree.
 */

import type { Envelope, Spec } from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { PostField } from '@stufftr/plugins/types';
import { fetchManifestAt } from '@stufftr/render/byAddress';
import { loadParents } from '@stufftr/render/load';
import { RENDER_FORMAT } from '@stufftr/render/schema';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/tree';
import { DEFAULT_DASHBOARD_COMPOSER_MESSAGES } from '@stufftr/web/dashboard-composer-messages';
import '@stufftr/web/spec-editor';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { checkedSpec, emptyBody, isBody, specEnvelope } from '../core';
import { DEFAULT_SPEC_MESSAGES, type SpecMessages } from './specMessages';
import { specStyles } from './specStyles';
import { specTreeItems } from './specTree';

/** The json-render spec of a body */
const renderSpec = (value: unknown): Spec | undefined =>
  isBody(value)
    ? value.find((entry) => entry.format.startsWith(`${RENDER_FORMAT}@`))?.spec
    : undefined;

@customElement('str-spec-input')
export class StrSpecInput extends StrElement {
  static override styles = [...strStyles, specStyles];

  @property({ attribute: false }) value: unknown;
  @property({ attribute: false }) field?: PostField;
  /** The post's values: the manifest's other keys */
  @property({ attribute: false }) formData: Readonly<Record<string, unknown>> = {};

  @state() _parent?: Envelope;
  @state() _issues: readonly ManifestIssue[] = [];
  _extends?: string;

  /** The manifest being written: the body with the post's other values */
  _manifest(): Envelope {
    return specEnvelope(
      isBody(this.value) ? this.value : emptyBody(),
      this.formData,
      this.field?.id
    );
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has('value') && !changed.has('formData')) return;
    const manifest = this._manifest();
    void checkedSpec(manifest).then((loaded) => {
      if (JSON.stringify(this._manifest()) === JSON.stringify(manifest))
        this._issues = loaded.issues;
    });
    // Its parents again when `extends` changes
    const refs = JSON.stringify(manifest.extends ?? null);
    if (refs === this._extends) return;
    this._extends = refs;
    void loadParents(manifest, (ref) => fetchManifestAt(ref)).then((parent) => {
      if (this._extends === refs) this._parent = parent;
    });
  }

  _changed(e: CustomEvent<{ manifest: Envelope }>): void {
    e.stopPropagation();
    const value = e.detail.manifest.body;
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', { detail: { value }, bubbles: true, composed: true })
    );
  }

  override render() {
    return html`<str-spec-editor
      part="input"
      .manifest=${this._manifest()}
      .parent=${this._parent}
      .issues=${this._issues}
      .issueText=${DEFAULT_DASHBOARD_COMPOSER_MESSAGES.issue}
      @str-spec-change=${this._changed}
    ></str-spec-editor>`;
  }
}

@customElement('str-spec-view')
export class StrSpecView extends StrElement {
  static override styles = [...strStyles, specStyles];

  @property({ attribute: false }) value: unknown;
  @property({ attribute: false }) field?: PostField;
  @property({ attribute: false }) messages: Partial<SpecMessages> = {};

  override render() {
    const m = { ...DEFAULT_SPEC_MESSAGES, ...this.messages };
    const spec = renderSpec(this.value);
    if (!spec) return html`<p class="str-hint">${m.noSpec}</p>`;
    return html`<str-tree
      part="container"
      label=${m.tree}
      .items=${specTreeItems(spec, m.element)}
    ></str-tree>${nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-spec-input': StrSpecInput;
    'str-spec-view': StrSpecView;
  }
}
