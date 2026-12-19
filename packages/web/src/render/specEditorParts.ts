/** Template parts of <str-spec-editor> (#697): the element tree, and a form for one element */

import type { Spec } from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { CatalogEntry } from '@stufftr/render/catalog';
import type { ComponentLookup, RenderComponent } from '@stufftr/render/components';
import { type ControlKind, controlKind, controlText } from '@stufftr/render/propControls';
import type { PropProblem, PropsForm } from '@stufftr/render/propsForm';
import { registryLookup } from '@stufftr/render/registry';
import { ELEMENT_KEYS, type ElementKey, placeOf } from '@stufftr/render/specEdit';
import type { ElementOrigin } from '@stufftr/render/specInherit';
import { html, nothing, type TemplateResult } from 'lit';
import type { SpecEditorMessages } from './specEditorMessages';

export interface TreeContext {
  spec: Spec;
  selected?: string;
  origin?: ElementOrigin;
  issues: ReadonlyMap<string, readonly ManifestIssue[]>;
  m: SpecEditorMessages;
  pick: (id: string) => void;
  move: (id: string, by: -1 | 1) => void;
  remove: (id: string) => void;
}

const originOf = (ctx: TreeContext, id: string): string | undefined => {
  if (!ctx.origin) return undefined;
  if (ctx.origin.added.has(id)) return ctx.m.added;
  if (ctx.origin.changed.has(id)) return ctx.m.changed;
  return ctx.origin.inherited.has(id) ? ctx.m.inherited : undefined;
};

function node(ctx: TreeContext, id: string, seen: ReadonlySet<string>): TemplateResult {
  const element = ctx.spec.elements[id];
  const { m } = ctx;
  if (!element || seen.has(id)) return html`<li class="str-hint">${id}</li>`;
  const inside = new Set([...seen, id]);
  const issues = ctx.issues.get(id) ?? [];
  const origin = originOf(ctx, id);
  const groups = [
    ['', element.children ?? []] as const,
    ...Object.entries(element.slots ?? {}).map(([slot, ids]) => [slot, ids] as const),
  ].filter(([, ids]) => ids.length > 0);
  return html`<li>
    <div class="node">
      <button
        type="button"
        class="pick str-button str-text str-small ${ctx.selected === id ? 'str-selected' : ''}"
        part="button"
        aria-current=${ctx.selected === id ? 'true' : 'false'}
        @click=${() => ctx.pick(id)}
      >${m.element(id, element.type)}</button>
      ${origin ? html`<span class="str-badge str-tertiary">${origin}</span>` : nothing}
      ${issues.length > 0 ? html`<span class="str-badge str-warning" title=${issues.map((i) => i.code).join(', ')}>${issues.length}</span>` : nothing}
      ${
        id === ctx.spec.root
          ? nothing
          : html`
              <button type="button" class="str-icon-button" part="button" aria-label=${`${m.up}: ${id}`} @click=${() => ctx.move(id, -1)}>↑</button>
              <button type="button" class="str-icon-button" part="button" aria-label=${`${m.down}: ${id}`} @click=${() => ctx.move(id, 1)}>↓</button>
              <button type="button" class="str-icon-button" part="button" aria-label=${`${m.remove}: ${id}`} @click=${() => ctx.remove(id)}>×</button>
            `
      }
    </div>
    ${groups.map(
      ([slot, ids]) => html`${slot ? html`<span class="slot">${slot}</span>` : nothing}
        <ul class="tree">${ids.map((child) => node(ctx, child, inside))}</ul>`
    )}
  </li>`;
}

/** The elements as a tree from the root */
export const renderTree = (ctx: TreeContext): TemplateResult =>
  html`<ul class="tree" aria-label=${ctx.m.elements}>${node(ctx, ctx.spec.root, new Set())}</ul>`;

/** The index an element moves to, one up or down in its place */
export function movedIndex(spec: Spec, id: string, by: -1 | 1): number | undefined {
  const place = placeOf(spec, id);
  if (!place || place.index === undefined) return undefined;
  const to = place.index + by;
  return to < 0 ? undefined : by === 1 ? to + 1 : to;
}

export interface FormContext {
  spec: Spec;
  id: string;
  entry?: CatalogEntry;
  issues: readonly ManifestIssue[];
  /** The text of controls that don't parse, by name */
  drafts: ReadonlyMap<string, { text: string; problem: string }>;
  m: SpecEditorMessages;
  issueText: (issue: ManifestIssue) => string;
  setProp: (name: string, kind: ControlKind, text: string, checked?: boolean) => void;
  setKey: (key: ElementKey, text: string) => void;
  /** The props that have fields, as a generated post (`propsForm`), drawn by `<str-render>` */
  form?: { form: PropsForm; state: Record<string, unknown>; host: Record<string, unknown> };
  /** What the form's post holds now */
  formChange: (post: Record<string, unknown>) => void;
  /** Columns of the form whose JSON doesn't parse */
  formProblems: readonly PropProblem[];
}

/** The props form's post: a container opening the post's state scope, with no Publish */
const FORM_POST: RenderComponent = {
  type: 'StrPost',
  tagName: () => 'div',
  props: [],
  slots: ['default'],
  scope: 'post',
  events: {},
};

const formLookup =
  (lookup: ComponentLookup): ComponentLookup =>
  (type) =>
    type === 'StrPost' ? FORM_POST : lookup(type);

function formPart(ctx: FormContext): TemplateResult | typeof nothing {
  const drawn = ctx.form;
  if (!drawn || drawn.form.nodes.length === 0) return nothing;
  const change = (e: Event) => {
    const { state, scope } = (e as CustomEvent<{ state: Record<string, unknown>; scope: string }>)
      .detail;
    if (scope === '') ctx.formChange((state.post ?? {}) as Record<string, unknown>);
  };
  return html`<str-render
      class="props-form"
      .spec=${drawn.form.spec}
      .post=${drawn.form.post}
      .state=${drawn.state}
      .host=${drawn.host}
      .components=${formLookup(registryLookup)}
      @str-state-change=${change}
    ></str-render>
    ${ctx.formProblems.map(
      (p) =>
        html`<p class="str-message str-error" role="alert">${p.name}: ${ctx.m.badJson(p.problem)}</p>`
    )}`;
}

function control(ctx: FormContext, name: string, schema: Record<string, unknown>): TemplateResult {
  const value = ctx.spec.elements[ctx.id]?.props?.[name];
  const kind = controlKind(schema, value);
  const draft = ctx.drafts.get(name);
  const text = draft?.text ?? controlText(kind, value);
  const id = `prop-${name}`;
  const description = typeof schema.description === 'string' ? schema.description : '';
  const change = (e: Event) => {
    const target = e.target as HTMLInputElement;
    ctx.setProp(name, kind, target.value, target.checked);
  };
  const input =
    kind === 'checkbox'
      ? html`<input id=${id} type="checkbox" part="input" .checked=${value === true} @change=${change} />`
      : kind === 'choice'
        ? html`<select id=${id} class="str-input" part="input" .value=${text} @change=${change}>
            <option value=""></option>
            ${(schema.enum as string[]).map((item) => html`<option value=${item} ?selected=${item === text}>${item}</option>`)}
          </select>`
        : kind === 'json'
          ? html`<textarea id=${id} class="str-input" part="input" spellcheck="false" .value=${text} @change=${change}></textarea>`
          : html`<input id=${id} class="str-input" part="input" type=${kind === 'number' ? 'number' : 'text'} .value=${text} @change=${change} />`;
  return html`<div class="str-field">
    <label class="str-label" for=${id}>${name}</label>
    ${input}
    ${description ? html`<span class="str-hint">${description}</span>` : nothing}
    ${draft ? html`<span class="str-message str-error" role="alert">${ctx.m.badJson(draft.problem)}</span>` : nothing}
  </div>`;
}

function keyControl(ctx: FormContext, key: ElementKey): TemplateResult {
  const value = ctx.spec.elements[ctx.id]?.[key];
  const draft = ctx.drafts.get(`$${key}`);
  const id = `key-${key}`;
  return html`<div class="str-field">
    <label class="str-label" for=${id}>${ctx.m.keys[key]}</label>
    <textarea
      id=${id}
      class="str-input"
      part="input"
      spellcheck="false"
      .value=${draft?.text ?? controlText('json', value)}
      @change=${(e: Event) => ctx.setKey(key, (e.target as HTMLTextAreaElement).value)}
    ></textarea>
    ${draft ? html`<span class="str-message str-error" role="alert">${ctx.m.badJson(draft.problem)}</span>` : nothing}
  </div>`;
}

/** The form of one element: its issues, its props from its contract, `visible`, `repeat`, `on` */
export function renderForm(ctx: FormContext): TemplateResult {
  const element = ctx.spec.elements[ctx.id];
  if (!element) return html`<p class="str-hint">${ctx.m.noElement}</p>`;
  const properties = ctx.entry?.props.properties ?? {};
  // Props without a field (bound to state, no plain type, not in the contract) are JSON
  const names = ctx.form
    ? ctx.form.form.json
    : [...new Set([...Object.keys(properties), ...Object.keys(element.props ?? {})])];
  return html`<div class="props">
    <h3 class="str-label">${ctx.m.element(ctx.id, element.type)}</h3>
    ${
      ctx.issues.length > 0
        ? html`<ul class="str-message str-warning" part="error">${ctx.issues.map((issue) => html`<li>${ctx.issueText(issue)}</li>`)}</ul>`
        : nothing
    }
    ${formPart(ctx)}
    ${names.map((name) => control(ctx, name, (properties[name] ?? {}) as Record<string, unknown>))}
    <span class="str-hint">${ctx.m.keysHint}</span>
    ${ELEMENT_KEYS.map((key) => keyControl(ctx, key))}
  </div>`;
}
