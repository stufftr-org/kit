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
import type { TreeBadge, TreeItem } from '@stufftr/ui/web/tree';
import '@stufftr/ui/web/reorder';
import { html, nothing, type TemplateResult } from 'lit';
import type { SpecEditorMessages } from './specEditorMessages';

export interface TreeContext {
  spec: Spec;
  origin?: ElementOrigin;
  issues: ReadonlyMap<string, readonly ManifestIssue[]>;
  m: SpecEditorMessages;
  issueText: (issue: ManifestIssue) => string;
  /** Whether elements of this type hold others (have slots): a "+" adds to them */
  holds?: (type: string) => boolean;
}

const originOf = (ctx: TreeContext, id: string): string | undefined => {
  if (!ctx.origin) return undefined;
  if (ctx.origin.added.has(id)) return ctx.m.added;
  if (ctx.origin.changed.has(id)) return ctx.m.changed;
  return ctx.origin.inherited.has(id) ? ctx.m.inherited : undefined;
};

function item(ctx: TreeContext, id: string, seen: ReadonlySet<string>, slot?: string): TreeItem {
  const element = ctx.spec.elements[id];
  const note = slot ? { note: slot } : {};
  if (!element || seen.has(id)) return { id, label: id, ...note };
  const inside = new Set([...seen, id]);
  const issues = ctx.issues.get(id) ?? [];
  const origin = originOf(ctx, id);
  const badges: TreeBadge[] = [
    ...(origin ? [{ text: origin, tone: 'tertiary' as const }] : []),
    ...(issues.length > 0
      ? [
          {
            text: String(issues.length),
            tone: 'warning' as const,
            title: issues.map(ctx.issueText).join(' '),
          },
        ]
      : []),
  ];
  const children = [
    ...(element.children ?? []).map((child) => item(ctx, child, inside)),
    ...Object.entries(element.slots ?? {}).flatMap(([name, ids]) =>
      ids.map((child) => item(ctx, child, inside, name))
    ),
  ];
  return {
    id,
    label: ctx.m.element(id, element.type),
    ...note,
    ...(ctx.holds?.(element.type) ? { addable: true } : {}),
    ...(badges.length > 0 ? { badges } : {}),
    ...(children.length > 0 ? { children } : {}),
  };
}

/** The elements as a tree's items, from the root; an element in a slot notes the slot */
export const treeItems = (ctx: TreeContext): TreeItem[] => [item(ctx, ctx.spec.root, new Set())];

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
  move: (by: -1 | 1) => void;
  remove: () => void;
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
    // The element's props, not the post around the editor: it mustn't read them as its own (#705)
    e.stopPropagation();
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

/** The messages' label, else the contract's title, else the key; the key as a code hint beside it */
function propLabel(ctx: FormContext, name: string, schema: Record<string, unknown>) {
  const label = ctx.m.propLabels[name] ?? (typeof schema.title === 'string' ? schema.title : name);
  return label === name ? label : html`${label} <code class="prop-key">${name}</code>`;
}

function control(ctx: FormContext, name: string, schema: Record<string, unknown>): TemplateResult {
  const value = ctx.spec.elements[ctx.id]?.props?.[name];
  const kind = controlKind(schema, value);
  const draft = ctx.drafts.get(name);
  const text = draft?.text ?? controlText(kind, value);
  const id = `prop-${name}`;
  const description = typeof schema.description === 'string' ? schema.description : '';
  const label = propLabel(ctx, name, schema);
  const change = (e: Event) => {
    const target = e.target as HTMLInputElement;
    ctx.setProp(name, kind, target.value, target.checked);
  };
  const input =
    kind === 'checkbox'
      ? html`<label class="str-checkbox"><input id=${id} type="checkbox" part="input" .checked=${value === true} @change=${change} />${label}</label>`
      : kind === 'choice'
        ? html`<select id=${id} class="str-input" part="input" .value=${text} @change=${change}>
            <option value=""></option>
            ${(schema.enum as string[]).map((item) => html`<option value=${item} ?selected=${item === text}>${item}</option>`)}
          </select>`
        : kind === 'json'
          ? html`<textarea id=${id} class="str-input" part="input" spellcheck="false" .value=${text} @change=${change}></textarea>`
          : html`<input id=${id} class="str-input" part="input" type=${kind === 'number' ? 'number' : 'text'} .value=${text} @change=${change} />`;
  return html`<div class="str-field">
    ${kind === 'checkbox' ? nothing : html`<label class="str-label" for=${id}>${label}</label>`}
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

/** An issue: what's wrong, then where (the pointer, quieter) */
export const issueLine = (issue: ManifestIssue, text: (issue: ManifestIssue) => string) =>
  html`<li>${text(issue)} ${issue.path ? html`<code class="pointer">${issue.path}</code>` : nothing}</li>`;

/** Moving and removing the element, at the top of its form beside its name; the root has neither */
function actions(ctx: FormContext): TemplateResult | typeof nothing {
  if (ctx.id === ctx.spec.root) return nothing;
  const place = placeOf(ctx.spec, ctx.id);
  const parent = place && ctx.spec.elements[place.parent];
  const siblings = (place?.slot ? parent?.slots?.[place.slot] : parent?.children) ?? [];
  const first = place?.index === 0;
  const last = place?.index === siblings.length - 1;
  const { m } = ctx;
  return html`<str-reorder
      exportparts="button"
      ?first=${first}
      ?last=${last}
      .messages=${{ moveUp: m.up, moveDown: m.down, remove: m.remove }}
      @str-move=${(e: CustomEvent<{ by: -1 | 1 }>) => ctx.move(e.detail.by)}
      @str-remove=${() => ctx.remove()}
    ></str-reorder>`;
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
    <div class="element-head" part="actions">
      <h3 class="str-label">${ctx.m.element(ctx.id, element.type)}</h3>
      ${actions(ctx)}
    </div>
    ${
      ctx.issues.length > 0
        ? html`<ul class="str-message str-warning" part="error">${ctx.issues.map((issue) => issueLine(issue, ctx.issueText))}</ul>`
        : nothing
    }
    ${formPart(ctx)}
    ${names.map((name) => control(ctx, name, (properties[name] ?? {}) as Record<string, unknown>))}
    <span class="str-hint">${ctx.m.keysHint}</span>
    ${ELEMENT_KEYS.map((key) => keyControl(ctx, key))}
  </div>`;
}
