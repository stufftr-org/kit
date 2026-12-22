/**
 * How `<str-render>` walks a spec below an element (#692): the state scope inside a post or a
 * dashboard, the elements placed in its slots, and a component's tag once its code has loaded.
 * Functions of the element drawing (`WalkHost`), so the element keeps only its state.
 */

import type { RenderComponent, RenderMode } from '@stufftr/render/components';
import { fieldPath, type Placed, type ResolvedElement } from '@stufftr/render/resolve';
import type { RenderRuntime } from '@stufftr/render/runtime';
import { postFieldIds, postState, startValue } from '@stufftr/render/scopes';
import type { Walk } from './renderTypes';

/** What the walk needs of `<str-render>` */
export interface WalkHost {
  readonly _mode: RenderMode;
  readonly _lookup: Parameters<typeof postFieldIds>[2];
  _scopes: Map<string, RenderRuntime>;
  _loading: Set<string>;
  _createRuntime(state?: Record<string, unknown>, elementKey?: () => string): RenderRuntime;
  _listen(runtime: RenderRuntime, scope: string): void;
  _node(walk: Walk, placed: Placed, parent: string): Element | undefined;
  requestUpdate(): void;
}

/** The walk inside an element: in a new state scope when it is a post or a dashboard */
export function innerWalk(
  host: WalkHost,
  walk: Walk,
  component: RenderComponent,
  placed: Placed,
  key: string
): Walk {
  const ancestors = [...walk.ancestors, placed.id];
  if (!component.scope) return { ...walk, ancestors };
  const fields = component.scope === 'post' ? postFieldIds(walk.spec, placed.id, host._lookup) : [];
  const isRoot = walk.ancestors.length === 0;
  const compose = host._mode === 'compose';
  let runtime = isRoot ? walk.runtime : host._scopes.get(key);
  if (!runtime) {
    const start = component.scope === 'post' ? postState(fields, walk.spec, compose) : {};
    runtime = host._createRuntime(start, () => key);
    host._scopes.set(key, runtime);
    host._listen(runtime, key);
  }
  // The root's runtime is the post's scope: its fields start the same way
  for (const id of fields) {
    if (runtime.store.get(fieldPath(id)) === undefined)
      runtime.store.set(fieldPath(id), startValue(walk.spec, id, compose));
  }
  return { ...walk, runtime, post: component.scope === 'post', ancestors };
}

/** The elements drawn in an element's default slot and named slots */
export function childNodes(
  host: WalkHost,
  walk: Walk,
  resolved: ResolvedElement,
  key: string
): Element[] {
  return [
    ...resolved.children.map((child) => ({ child, path: key, slot: '' })),
    ...Object.entries(resolved.slots).flatMap(([slot, children]) =>
      children.map((child) => ({ child, path: `${key}#${slot}`, slot }))
    ),
  ].flatMap(({ child, path, slot }) => {
    const node = host._node(walk, child, path);
    if (!node) return [];
    if (slot) node.setAttribute('slot', slot);
    else node.removeAttribute('slot');
    return [node];
  });
}

/** The component's tag in this mode once its code is loaded; starts loading it otherwise */
export function readyTag(host: WalkHost, component: RenderComponent): string | undefined {
  const tag = component.tagName(host._mode);
  if (!tag || customElements.get(tag) || !component.load) return tag;
  if (!host._loading.has(tag)) {
    host._loading.add(tag);
    const redraw = () => host.requestUpdate();
    void component.load().then(redraw, redraw);
  }
  return undefined;
}
