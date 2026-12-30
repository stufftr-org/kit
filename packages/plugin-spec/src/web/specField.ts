/**
 * <str-spec-input> and <str-spec-view>: the `spec` field (#560). The input is `<str-spec-editor>`
 * on the manifest the body makes with the post's other values (`.formData`: `extends` draws the
 * inherited elements, written only as changes); each change fires `str-value-changed` with the
 * body. By its width it stands the tree and the element's form side by side, stacked, or one at a
 * time with tabs (UI finding 6 on #691). A body given from outside (loaded, pasted as JSON) is
 * what it was opened as: the components changed since then whose elements are unchanged are
 * warnings (`str-field-issues`, so Publish asks first), with "Migrate" where a migration is
 * registered; each post type placed inline can be published as its own (#701), after which the
 * body names it (Q40.2). The view is the elements as a read-only tree.
 */

import type { Envelope, Spec } from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { onComponentsChange } from '@stufftr/plugins/components';
import { onFieldsChange } from '@stufftr/plugins/fields';
import type { PostField } from '@stufftr/plugins/types';
import { loadParents } from '@stufftr/render/load';
import type { OutdatedComponent } from '@stufftr/render/outdatedComponents';
import { registeredCatalog } from '@stufftr/render/registry';
import { RENDER_FORMAT } from '@stufftr/render/schema';
import { loadSpecTypes } from '@stufftr/render/specLoading';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/segmented';
import '@stufftr/ui/web/tree';
import { followLayout, type WidthLayout } from '@stufftr/ui/web/width-layout';
import { DEFAULT_MANIFEST_MESSAGES, type ManifestMessages } from '@stufftr/web/manifest-messages';
import './specEditor';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { inlineTypeToPublish, migrated, stillOutdated } from '../actions';
import { checkedSpec, emptyBody, fieldManifest, isBody, relaysOf } from '../core';
import { inlineTypesTemplate, outdatedTemplate, outdatedTexts } from './specActions';
import { DEFAULT_SPEC_MESSAGES, type SpecMessages } from './specMessages';
import { specStyles } from './specStyles';
import { specTreeItems } from './specTree';

/** By its own width: tabs below 24rem, the tree above the form below 60rem, else side by side */
const FIELD_STEPS = { phone: 24, wide: 60 };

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
  @property({ attribute: false }) messages: Partial<SpecMessages & ManifestMessages> = {};

  @state() _parent?: Envelope;
  @state() _issues: readonly ManifestIssue[] = [];
  @state() _layout: WidthLayout = 'wide';
  /** On a phone: the tree, the page or the picked element's form; wider: the tree or the page */
  @state() _tab: 'tree' | 'page' | 'element' = 'tree';
  @state() _busy = false;
  @state() _notice?: { text: string; tone: 'success' | 'error' };
  _extends?: string;
  /** The manifest as opened: what changes are measured from */
  _opened?: Envelope;
  /** The body this input sent last: a value other than it was given from outside */
  _sent: unknown;
  /** The warnings sent last, as text */
  _warned = '';
  _stops: (() => void)[] = [];

  get _m(): SpecMessages & ManifestMessages {
    return { ...DEFAULT_SPEC_MESSAGES, ...DEFAULT_MANIFEST_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A component or field registered (a stub loading): checked and drawn again
    const again = () => {
      this._check();
      this.requestUpdate();
    };
    this._stops = [
      followLayout(
        this,
        (layout) => {
          this._layout = layout;
        },
        FIELD_STEPS
      ),
      onComponentsChange(again),
      onFieldsChange(again),
    ];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const stop of this._stops) stop();
    this._stops = [];
  }

  /** Loads the types it uses and checks the manifest as it is now; its issues show unless it changed meanwhile */
  _check(): void {
    const manifest = this._manifest();
    // The stubs of the types it uses: their contracts make the elements' forms
    const spec = renderSpec(this.value);
    if (spec) void loadSpecTypes(spec as never, registeredCatalog());
    void checkedSpec(manifest).then((loaded) => {
      if (JSON.stringify(this._manifest()) === JSON.stringify(manifest))
        this._issues = loaded.issues;
    });
  }

  /** The manifest being written: the body with the post's other values */
  _manifest(): Envelope {
    return fieldManifest(isBody(this.value) ? this.value : emptyBody(), this.formData, this.field)
      .manifest;
  }

  /** Components changed since it was opened, their elements unchanged */
  _outdated(): OutdatedComponent[] {
    return stillOutdated(this._opened, this._manifest());
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has('value') && !changed.has('formData')) return;
    const manifest = this._manifest();
    // Given from outside: opened as it is now
    if (changed.has('value') && this.value !== this._sent) this._opened = manifest;
    this._check();
    // Its parents again when `extends` changes
    const refs = JSON.stringify(manifest.extends ?? null);
    if (refs === this._extends) return;
    this._extends = refs;
    void loadParents(manifest, (ref) => fetchManifestAt(ref)).then((parent) => {
      if (this._extends === refs) this._parent = parent;
    });
  }

  override updated(): void {
    // The outdated components as warnings: Publish asks first while they are unchanged
    const warnings = outdatedTexts(this._outdated(), this._m);
    const said = JSON.stringify(warnings);
    if (said === this._warned) return;
    this._warned = said;
    this.dispatchEvent(
      new CustomEvent('str-field-issues', {
        detail: { warnings },
        bubbles: true,
        composed: true,
      })
    );
  }

  _send(value: unknown): void {
    this._sent = value;
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', { detail: { value }, bubbles: true, composed: true })
    );
  }

  _changed(e: CustomEvent<{ manifest: Envelope }>): void {
    e.stopPropagation();
    this._notice = undefined;
    this._send(e.detail.manifest.body);
  }

  /** Applies a component's registered migration (the author's "Migrate") */
  _migrate(outdated: OutdatedComponent): void {
    const done = migrated(this._manifest(), outdated);
    if (done.success) this._send(done.data);
    else this._notice = { text: this._m.migrateFailed(done.error.message), tone: 'error' };
  }

  /** Publishes a post type placed inline as its own manifest; the body then names it (#701) */
  async _publishPart(part: string, name: string): Promise<void> {
    if (this._busy) return;
    this._busy = true;
    this._notice = undefined;
    try {
      const [{ signedInPubkey }, { publishManifest }] = await Promise.all([
        import('@stufftr/posts'),
        import('@stufftr/render/publishManifest'),
      ]);
      const pubkey = await signedInPubkey(undefined, true);
      if (!pubkey) throw new Error(this._m.signIn);
      const built = inlineTypeToPublish(this._manifest(), part, pubkey);
      if (!built) return;
      const relays = relaysOf(this.field);
      const sent = await publishManifest(built.manifest, relays ? { relays } : {});
      if (!sent.success) throw new Error(this._m.failed);
      this._send(built.page.body);
      this._notice = { text: this._m.partPublished(name), tone: 'success' };
    } catch (error) {
      this._notice = {
        text: error instanceof Error ? error.message : this._m.failed,
        tone: 'error',
      };
    } finally {
      this._busy = false;
    }
  }

  /** How the editor stands: side by side when wide, stacked, or one panel on a phone */
  _editorLayout(): 'columns' | 'stacked' | 'tree' | 'element' {
    if (this._layout === 'wide') return 'columns';
    if (this._layout === 'notebook') return 'stacked';
    return this._tab === 'element' ? 'element' : 'tree';
  }

  _tabs(m: SpecMessages) {
    if (this._layout !== 'phone') return nothing;
    return html`<str-segmented
      exportparts="button"
      .options=${[{ value: 'tree', label: m.treeTab }, { value: 'page', label: m.pageTab }, { value: 'element', label: m.elementTab }]}
      value=${this._tab}
      @str-segmented-change=${(e: CustomEvent<{ value: string }>) => {
        this._tab = e.detail.value as typeof this._tab;
      }}
    ></str-segmented>`;
  }

  override render() {
    const m = this._m;
    const manifest = this._manifest();
    // The body's issues at their elements; the manifest's others show under the field (its check)
    return html`${this._tabs(m)}<str-spec-editor
        part="input"
        .manifest=${manifest}
        .parent=${this._parent}
        .issues=${this._issues.filter((issue) => issue.path.startsWith('/body/'))}
        .issueText=${m.issue}
        layout=${this._editorLayout()}
        view=${this._tab === 'page' ? 'page' : 'tree'}
        @str-spec-view-change=${(e: CustomEvent<{ view: 'tree' | 'page' }>) => {
          this._tab = e.detail.view;
        }}
        @str-select=${(e: CustomEvent<{ selected: string }>) => {
          // On the page the form comes up from below it
          if (this._layout === 'phone' && e.detail.selected && this._tab === 'tree')
            this._tab = 'element';
        }}
        @str-spec-change=${this._changed}
      ></str-spec-editor>
      ${outdatedTemplate(this._outdated(), m, (o) => this._migrate(o))}
      ${inlineTypesTemplate(manifest, m, this._busy, (part, name) => {
        void this._publishPart(part, name);
      })}
      ${
        this._notice
          ? html`<p class="str-message str-${this._notice.tone}" role="alert">${this._notice.text}</p>`
          : nothing
      }`;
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
