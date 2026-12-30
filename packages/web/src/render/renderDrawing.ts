/**
 * How `<str-render>` draws (#692, #732): json-render-lit's drawing (`createDrawing`), with what is
 * stufftr's own. A `StrPost` and a `StrDashboard` have a state of their own; inside a post, a
 * field is bound by its id, gets its entry in the loader's field list and what publishing refused;
 * a post's `submit` publishes it; the relays a spec names go through the reader's choice.
 */

import {
  createDrawing,
  type Drawing,
  type DrawnAt,
  type StateScope,
} from '@stufftr/json-render-lit/web/drawing';
import type { Envelope } from '@stufftr/manifest/envelope';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  type ComponentLookup,
  elementProperties,
  type ManifestRelaysContext,
  outputValue,
  type RenderComponent,
  type RenderMode,
} from '@stufftr/render/components';
import { fieldBinding, fieldPath, type ResolvedElement } from '@stufftr/render/resolve';
import type { HostState, RenderRuntime } from '@stufftr/render/runtime';
import { MAX_SPEC_DEPTH, postFieldIds, postState, startValue } from '@stufftr/render/scopes';
import { isOwnPublish } from './publishGuard';
import { isToldByPost } from './renderFailures';
import type { RenderMessages } from './renderMessages';
import { groupKept } from './renderPersist';
import { eventBindings, loadedField, postChecks } from './renderPost';
import { markPlaced } from './siteRelays';

/** What the drawing reads of `<str-render>` */
export interface DrawingHost {
  readonly _mode: RenderMode;
  readonly _lookup: ComponentLookup;
  readonly _m: RenderMessages;
  readonly _namedRelays: ManifestRelaysContext;
  readonly _runtime?: RenderRuntime;
  /** Field errors publishing reported, per post scope */
  readonly _postErrors: WeakMap<RenderRuntime, Readonly<Record<string, string>>>;
  readonly post?: NostrPostManifest;
  readonly host?: HostState;
  readonly postTypes?: Readonly<Record<string, Envelope>>;
  readonly persist?: Readonly<Record<string, string>>;
  _createRuntime(state?: Record<string, unknown>, elementKey?: () => string): RenderRuntime;
  _listen(runtime: RenderRuntime, scope: string): void;
  requestUpdate(): void;
}

/** The scope of a post's fields (`DrawnAt.scope`) */
const POST = 'post';

/** The state inside a post or a dashboard; a post's starts with its fields */
function stateScope(
  host: DrawingHost,
  component: RenderComponent,
  { spec, id, key }: DrawnAt
): StateScope<RenderRuntime> | undefined {
  if (!component.scope) return undefined;
  const fields = component.scope === POST ? postFieldIds(spec, id, host._lookup) : [];
  const compose = host._mode === 'compose';
  return {
    kind: component.scope,
    create: () => {
      const start = component.scope === POST ? postState(fields, spec, compose) : {};
      const runtime = host._createRuntime(start, () => key);
      host._listen(runtime, key);
      return runtime;
    },
    // The root's runtime is the post's scope: its fields start the same way
    enter: (runtime) => {
      for (const field of fields) {
        if (runtime.store.get(fieldPath(field)) === undefined)
          runtime.store.set(fieldPath(field), startValue(spec, field, compose));
      }
    },
  };
}

/** Whether an element's press adds to the viewed page (`composeLinked`): there is none yet */
const addsToPage = (element: { on?: object } | undefined): boolean =>
  Object.values(element?.on ?? {})
    .flat()
    .some((binding) => binding?.action === 'composeLinked');

/** Whether it would change the whole page (`wholePage`), which belongs to an app or another manifest */
const changesOthersPage = (
  host: DrawingHost,
  { wholePage }: RenderComponent,
  element: { props?: Record<string, unknown> } | undefined
): boolean => host.host?.embedded === true && !!wholePage?.some((prop) => element?.props?.[prop]);

const isPostField = (component: RenderComponent, at: DrawnAt): boolean =>
  at.scope === POST && component.field === true;

/**
 * What a `StrPost` a page places is composed with (#799), itself drawing the form: the post type
 * inline in the page (`postTypes`), or the one `postType` names. Not one: the page's own root, a
 * post shown by its `address`, one inside another post, and any on the page of an event
 */
function pageForm(
  host: DrawingHost,
  component: RenderComponent,
  at: DrawnAt
): { manifest?: Envelope } | undefined {
  if (component.scope !== POST || at.root || at.scope === POST) return undefined;
  if (host._mode === 'edit' || host.host?.event) return undefined;
  const { address, postType } = at.spec.elements[at.id]?.props ?? {};
  if (address !== undefined) return undefined;
  if (postType !== undefined) return {};
  const manifest = host.postTypes?.[at.id];
  return manifest && { manifest };
}

/** An element's properties: its component's, for the props, the mode, its errors and its field */
function strProperties(
  host: DrawingHost,
  component: RenderComponent,
  resolved: ResolvedElement,
  given: { runtime: RenderRuntime; at: DrawnAt; errors: readonly string[] }
): Record<string, unknown> {
  const { runtime, at } = given;
  const refused = host._postErrors.get(runtime)?.[resolved.id];
  const errors = [...given.errors, ...(refused ? [refused] : [])];
  // The root post's fields are the loader's (a group's with its rows)
  const isRoot = isPostField(component, at) && runtime === host._runtime;
  const field = isRoot ? loadedField(host.post, resolved.id) : undefined;
  const form = pageForm(host, component, at);
  const properties = elementProperties(component, resolved.props, {
    id: resolved.id,
    mode: form ? 'compose' : host._mode,
    state: runtime.state(),
    ...(errors.length > 0 ? { errors } : {}),
    ...(field ? { field } : {}),
    manifestRelays: host._namedRelays,
    written: (resolved.element.props ?? {}) as Record<string, unknown>,
    ...(resolved.scope ? { scope: resolved.scope } : {}),
    kept: [...groupKept(host.persist), ...runtime.privatePaths()],
  });
  if (changesOthersPage(host, component, resolved.element))
    return { ...properties, embedded: true };
  // The page's context, with the mode it is drawn in itself
  if (form) return { ...properties, ...form, host: host.host };
  // A list draws the posts of the page's own forms with them, also when the page isn't published
  const forms = component.viewOnly ? Object.values(host.postTypes ?? {}) : [];
  return forms.length > 0 ? { ...properties, envelope: forms } : properties;
}

export const renderDrawing = (host: DrawingHost): Drawing<RenderRuntime> =>
  createDrawing<RenderComponent, RenderRuntime>({
    component: (type) => host._lookup(type),
    // A feed or an agenda has no part in composing a post, nor has the "Add" beside it
    tagName: (component, { spec, id }) =>
      (host._mode === 'compose' && (component.viewOnly || addsToPage(spec.elements[id]))) ||
      (!component.offers && changesOthersPage(host, component, spec.elements[id]))
        ? undefined
        : component.tagName(host._mode),
    properties: (component, resolved, given) => strProperties(host, component, resolved, given),
    bind: (component, at) => (isPostField(component, at) ? fieldBinding(at.id) : {}),
    scope: (component, at) => stateScope(host, component, at),
    // A field's children are its own (a group draws its rows), and a form's on a page
    drawsOwnChildren: (component, at) =>
      component.field === true || pageForm(host, component, at) !== undefined,
    outputValue,
    actions: eventBindings,
    isOwn: (component, event) => isOwnPublish(event, component),
    checks: (checks, path) => (path.startsWith('/post/') ? postChecks(checks, host.post) : checks),
    isTold: isToldByPost,
    created: markPlaced,
    redraw: () => host.requestUpdate(),
    messages: () => host._m,
    maxDepth: MAX_SPEC_DEPTH,
  });
