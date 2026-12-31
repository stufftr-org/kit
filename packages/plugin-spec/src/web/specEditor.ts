/**
 * <str-spec-editor>: a manifest's body edited element by element (#697), for composers: the
 * elements as a tree (add, remove, order), the picked element's props as a form from its catalog
 * contract, its `visible`, `repeat` and `on`, and its issues. With `parent` (the merged parents
 * of an `extends`), each element shows whether it's inherited, changed or added, and what's
 * written is only the changes (`ownChanges`). Each change fires `str-spec-change` (detail
 * `{ manifest }`, the envelope as written). The renderer's body (`json-render`) is edited; other
 * bodies are kept. `view` "page" shows the page itself instead of the tree (`<str-spec-page>`,
 * #947), and `str-spec-view-change` says when the user switches. Parts: `container`, `button`, `input`, `error`.
 */

import type { Envelope, Spec } from '@stufftr/manifest/envelope';
import { mergeEnvelope } from '@stufftr/manifest/envelopeMerge';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { BuiltCatalog, CatalogEntry } from '@stufftr/render/catalog';
import { type ControlKind, parseControl } from '@stufftr/render/propControls';
import { formProps, type PropProblem, type PropsForm, propsForm } from '@stufftr/render/propsForm';
import { newElementProps, registeredCatalog } from '@stufftr/render/registry';
import { RENDER_FORMAT } from '@stufftr/render/schema';
import { issuesByElement } from '@stufftr/render/specContracts';
import {
  addElement,
  type EditResult,
  type ElementKey,
  freeId,
  moveElement,
  placeOf,
  removeElement,
  setElementKey,
  setProp,
} from '@stufftr/render/specEdit';
import {
  type ElementOrigin,
  elementOrigins,
  type InheritWarning,
  inheritWarnings,
  ownChanges,
  sameValue,
} from '@stufftr/render/specInherit';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@stufftr/web/render';
import { DEFAULT_SPEC_EDITOR_MESSAGES, type SpecEditorMessages } from './specEditorMessages';
import '@stufftr/ui/web/segmented';
import '@stufftr/ui/web/tree';
import './specPage';
import { issueLine, movedIndex, renderForm, treeItems } from './specEditorParts';
import { specEditorStyles } from './specEditorStyles';
import type { PageTextDetail } from './specPage';

// The subpath `@stufftr/plugin-spec/spec-editor` gives its texts too
export { DEFAULT_SPEC_EDITOR_MESSAGES, type SpecEditorMessages } from './specEditorMessages';

/** The index of the renderer's body */
const bodyIndex = (envelope: Envelope): number =>
  envelope.body.findIndex((entry) => entry.format.startsWith(`${RENDER_FORMAT}@`));

@customElement('str-spec-editor')
export class StrSpecEditor extends StrElement {
  static override styles = [...strStyles, specEditorStyles];

  /** The manifest as written (with `parent`: the child's changes) */
  @property({ attribute: false }) manifest?: Envelope;
  /** The merged parents of its `extends` */
  @property({ attribute: false }) parent?: Envelope;
  /** Its issues (from `loadForRender`), shown at their element */
  @property({ attribute: false }) issues: readonly ManifestIssue[] = [];
  /** How an issue reads */
  @property({ attribute: false }) issueText: (issue: ManifestIssue) => string = (issue) =>
    `${issue.code}${issue.detail ? `: ${issue.detail}` : ''}`;
  @property({ attribute: false }) catalog: () => BuiltCatalog = registeredCatalog;
  @property({ attribute: false }) messages: Partial<SpecEditorMessages> = {};
  /**
   * How tree and form stand (UI finding 6 on #691): `columns` side by side, `stacked` one above
   * the other, `tree` or `element` only that one (a phone's tabs); unset, by the editor's width
   */
  @property({ reflect: true }) layout?: 'columns' | 'stacked' | 'tree' | 'element';

  /** The elements as a tree, or on the page as it is drawn */
  @property() view: 'tree' | 'page' = 'tree';

  @state() _selected?: string;
  @state() _drafts = new Map<string, { text: string; problem: string }>();
  @state() _error?: string;
  @state() _addType = '';
  @state() _addSlot = '';
  @state() _addId = '';
  @state() _formProblems: readonly PropProblem[] = [];
  /** The picked element's props form, kept while it's typed into (rebuilt on other edits) */
  _propsForm?: {
    key: string;
    form: PropsForm;
    state: Record<string, unknown>;
    host: Record<string, unknown>;
  };
  _formVersion = 0;

  get _m(): SpecEditorMessages {
    return { ...DEFAULT_SPEC_EDITOR_MESSAGES, ...this.messages };
  }

  /** The envelope as it reads, parents merged */
  get _edited(): Envelope | undefined {
    if (!this.manifest) return undefined;
    return this.parent ? mergeEnvelope(this.parent, this.manifest).envelope : this.manifest;
  }

  get _spec(): Spec | undefined {
    const edited = this._edited;
    return edited ? edited.body[bodyIndex(edited)]?.spec : undefined;
  }

  /** Writes an edit: the envelope with the new spec, as the child's changes with a parent */
  _apply(result: EditResult, select?: string, fromForm = false): void {
    if (!fromForm) this._formVersion += 1;
    if (!result.success) {
      this._error = this._m.editError[result.error.code](result.error.id);
      return;
    }
    const edited = this._edited;
    if (!edited) return;
    const index = bodyIndex(edited);
    const body = edited.body.map((entry, i) =>
      i === index ? { ...entry, spec: result.data } : entry
    );
    const next = { ...edited, body };
    const written = this.parent
      ? ownChanges(this.parent, next, this.manifest?.extends ?? [])
      : next;
    this.manifest = written as Envelope;
    this._error = undefined;
    if (select !== undefined) this._select(select);
    this.dispatchEvent(
      new CustomEvent('str-spec-change', {
        detail: { manifest: written },
        bubbles: true,
        composed: true,
      })
    );
  }

  /** What was typed into a control, parsed; one that doesn't parse stays as a draft */
  _parsed(
    draft: string,
    kind: ControlKind,
    text: string,
    checked?: boolean
  ): { value: unknown } | undefined {
    const parsed = parseControl(kind, text, checked);
    if (!parsed.success) {
      this._drafts = new Map(this._drafts).set(draft, { text, problem: parsed.error });
      return undefined;
    }
    this._drafts = new Map([...this._drafts].filter(([name]) => name !== draft));
    return { value: parsed.data };
  }

  /** A text typed on the page: the element's own form shows it after */
  _setText({ id, name, value }: PageTextDetail): void {
    const spec = this._spec;
    if (spec) this._apply(setProp(spec, id, name, value.trim() === '' ? undefined : value));
  }

  _setView(view: string): void {
    this.view = view === 'page' ? 'page' : 'tree';
    this.dispatchEvent(new CustomEvent('str-spec-view-change', { detail: { view: this.view } }));
  }

  _setProp(name: string, kind: ControlKind, text: string, checked?: boolean): void {
    const spec = this._spec;
    const id = this._selected;
    const parsed = this._parsed(name, kind, text, checked);
    if (spec && id && parsed) this._apply(setProp(spec, id, name, parsed.value));
  }

  /** The props form's post changed: its props are written, those that changed */
  _formChange(post: Record<string, unknown>): void {
    const spec = this._spec;
    const id = this._selected;
    const form = this._propsForm?.form;
    if (!spec || !id || !form) return;
    const read = formProps(form, post);
    this._formProblems = read.success ? [] : read.error;
    if (!read.success) return;
    const props = spec.elements[id]?.props ?? {};
    let result: EditResult = { success: true, data: spec };
    for (const [name, value] of Object.entries(read.data)) {
      if (result.success && !sameValue(props[name], value))
        result = setProp(result.data, id, name, value);
    }
    if (!result.success || result.data !== spec) this._apply(result, undefined, true);
  }

  /** The picked element's props form, from its contract */
  _formOf(spec: Spec, id: string, entry: CatalogEntry | undefined) {
    const element = spec.elements[id];
    if (!entry || !element) return undefined;
    const key = `${id}|${element.type}|${this._formVersion}`;
    if (this._propsForm?.key !== key) {
      const form = propsForm(entry.props.properties, element.props ?? {}, this._m.propLabels);
      this._propsForm = { key, form, state: { post: form.values }, host: { mode: 'compose' } };
      this._formProblems = [];
    }
    return this._propsForm;
  }

  /** `visible`, `repeat`, `on`: their drafts are under `$<key>` */
  _setKey(key: ElementKey, text: string): void {
    const spec = this._spec;
    const id = this._selected;
    const parsed = this._parsed(`$${key}`, 'json', text);
    if (spec && id && parsed) this._apply(setElementKey(spec, id, key, parsed.value));
  }

  /** Picks an element (`''`: none); the slot to add into starts again at its default */
  _select(id: string): void {
    if (id !== this._selected) this._addSlot = '';
    this._selected = id || undefined;
  }

  /** "+" on a tree node: picks it and moves to the form that adds into it (UI finding 7 on #691) */
  async _startAdding(id: string): Promise<void> {
    if (id !== this._selected) this._drafts = new Map();
    this._select(id);
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLSelectElement>('#add-type')?.focus();
  }

  _addTo(): void {
    const spec = this._spec;
    const parent = this._selected ?? spec?.root;
    if (!spec || !parent || !this._addType) return;
    const id = this._addId.trim() || freeId(spec, this._addType);
    const slot = this._addSlot && this._addSlot !== 'default' ? { slot: this._addSlot } : {};
    const props = newElementProps(this._addType);
    this._apply(addElement(spec, id, this._addType, { parent, ...slot }, props), id);
    if (this._error === undefined) this._addId = '';
  }

  _move(id: string, by: -1 | 1): void {
    const spec = this._spec;
    const place = spec && placeOf(spec, id);
    const index = spec && movedIndex(spec, id, by);
    if (!spec || !place || index === undefined) return;
    this._apply(moveElement(spec, id, { ...place, index }));
  }

  _remove(id: string): void {
    const spec = this._spec;
    if (!spec) return;
    this._apply(removeElement(spec, id), this._selected === id ? spec.root : undefined);
  }

  _addForm(spec: Spec) {
    const m = this._m;
    const catalog = this.catalog();
    const parentId = this._selected ?? spec.root;
    const parent = catalog.entries.get(spec.elements[parentId]?.type ?? '');
    const slots = parent?.slots ?? [];
    if (slots.length === 0) return nothing;
    // Types whose element loads later (a field plugin's stub) too: checking loads them
    const types = [...new Set([...catalog.entries.keys(), ...catalog.stubs.keys()])].sort();
    const submit = (e: Event) => {
      e.preventDefault();
      this._addTo();
    };
    return html`<form class="add" @submit=${submit}>
      <div class="str-field">
        <label class="str-label" for="add-type">${m.type}</label>
        <select id="add-type" class="str-input" part="input" .value=${this._addType} @change=${(
          e: Event
        ) => {
          this._addType = (e.target as HTMLSelectElement).value;
        }}>
          <option value=""></option>
          ${types.map((type) => html`<option value=${type} ?selected=${type === this._addType}>${type}</option>`)}
        </select>
      </div>
      ${
        slots.length > 1
          ? html`<div class="str-field">
              <label class="str-label" for="add-slot">${m.slot}</label>
              <select id="add-slot" class="str-input" part="input" @change=${(e: Event) => {
                this._addSlot = (e.target as HTMLSelectElement).value;
              }}>
                ${slots.map((slot) => html`<option value=${slot} ?selected=${slot === this._addSlot}>${slot}</option>`)}
              </select>
            </div>`
          : nothing
      }
      <div class="str-field">
        <label class="str-label" for="add-id">${m.newId}</label>
        <input id="add-id" class="str-input" part="input" .value=${this._addId} placeholder=${this._addType ? freeId(spec, this._addType) : ''} @input=${(
          e: Event
        ) => {
          this._addId = (e.target as HTMLInputElement).value;
        }} />
      </div>
      <button type="submit" class="str-button str-tonal" part="button" ?disabled=${!this._addType} aria-label=${m.addTo(parentId)}>${m.add}</button>
    </form>`;
  }

  /** Where each element comes from, and the child's warnings, with a parent */
  _inheritance(spec: Spec): { origin?: ElementOrigin; warnings: InheritWarning[] } {
    const { parent, manifest } = this;
    if (!parent || !manifest) return { warnings: [] };
    const parentSpec = parent.body[bodyIndex(parent)]?.spec;
    return {
      origin: elementOrigins(parentSpec, spec),
      warnings: inheritWarnings(parent, manifest),
    };
  }

  _form(
    spec: Spec,
    selected: string | undefined,
    issues: ReadonlyMap<string, readonly ManifestIssue[]>
  ) {
    const m = this._m;
    if (!selected) return html`<p class="str-hint">${m.noElement}</p>`;
    const entry = this.catalog().entries.get(spec.elements[selected]?.type ?? '');
    const form = this._formOf(spec, selected, entry);
    return renderForm({
      ...(form ? { form } : {}),
      formChange: (post) => this._formChange(post),
      formProblems: this._formProblems,
      spec,
      id: selected,
      ...(entry ? { entry } : {}),
      issues: issues.get(selected) ?? [],
      drafts: this._drafts,
      m,
      issueText: this.issueText,
      setProp: (name, kind, text, checked) => this._setProp(name, kind, text, checked),
      setKey: (key, text) => this._setKey(key, text),
      move: (by) => this._move(selected, by),
      remove: () => this._remove(selected),
    });
  }

  override render() {
    const m = this._m;
    const spec = this._spec;
    const edited = this._edited;
    if (!spec || !edited) return nothing;
    const { byElement, rest } = issuesByElement(edited, this.issues, bodyIndex(edited));
    const { origin, warnings } = this._inheritance(spec);
    const selected = this._selected && spec.elements[this._selected] ? this._selected : undefined;
    const onPage = this.view === 'page';
    const picked = (e: CustomEvent<{ selected: string }>) => {
      this._select(e.detail.selected);
      this._drafts = new Map();
    };
    const tree = () => html`<str-tree
          label=${m.elements}
          exportparts="container: tree"
          .items=${treeItems({
            spec,
            ...(origin ? { origin } : {}),
            issues: byElement,
            m,
            issueText: this.issueText,
            holds: (type) => (this.catalog().entries.get(type)?.slots.length ?? 0) > 0,
          })}
          selected=${selected ?? ''}
          .messages=${{ addTo: m.addTo }}
          @str-select=${picked}
          @str-tree-add=${(e: CustomEvent<{ id: string }>) => this._startAdding(e.detail.id)}
        ></str-tree>`;
    const page = () => html`<str-spec-page
          exportparts="container: page"
          .manifest=${edited}
          .spec=${spec}
          .catalog=${this.catalog}
          .messages=${m}
          selected=${selected ?? ''}
          @str-select=${picked}
          @str-page-text=${(e: CustomEvent<PageTextDetail>) => this._setText(e.detail)}
        ></str-spec-page>`;
    const classes = `editor ${onPage ? 'on-page' : ''} ${selected ? 'picked' : ''}`;
    return html`<div class=${classes} part="container">
      <section class="tree-panel" aria-label=${m.elements}>
        <str-segmented
          exportparts="button"
          label=${m.view}
          .options=${[
            { value: 'tree', label: m.views.tree },
            { value: 'page', label: m.views.page },
          ]}
          value=${this.view}
          @str-segmented-change=${(e: CustomEvent<{ value: string }>) => this._setView(e.detail.value)}
        ></str-segmented>
        ${onPage ? page() : tree()}
        ${this._addForm(spec)}
        ${this._error ? html`<p class="str-message str-error" part="error" role="alert">${this._error}</p>` : nothing}
        ${
          rest.length + warnings.length > 0
            ? html`<ul class="str-message str-warning" part="error">
                ${rest.map((issue) => issueLine(issue, this.issueText))}
                ${warnings.map((w) => html`<li>${m.warnings[w.code](w.path, w.ids)}</li>`)}
              </ul>`
            : nothing
        }
      </section>
      <section class="form-panel" aria-label=${m.props}>${this._form(spec, selected, byElement)}</section>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-spec-editor': StrSpecEditor;
  }
}
