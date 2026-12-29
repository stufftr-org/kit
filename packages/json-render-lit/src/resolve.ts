/**
 * @stufftr/json-render-lit - One element of a spec as it is now: whether it shows, its props with
 * every expression resolved, which props are bound to state (two-way), and the elements placed
 * in it, by slot, with `repeat` expanded into one scope per item. Pure: the state comes in.
 */

import {
  evaluateVisibility,
  getByPath,
  type PropResolutionContext,
  resolveBindings,
  resolveElementProps,
  resolveRepeatItemStatePath,
  resolveRepeatStatePath,
  type Spec,
  splitRepeatVisibility,
  type UIElement,
} from '@json-render/core';
import type { RepeatScope } from './runtime';

/** An element placed in another, with the repeat scope it renders in */
export interface Placed {
  /** The element's id in `spec.elements` */
  id: string;
  /** Unique among its siblings: the id, and the item's key or index in a repeat */
  key: string;
  scope?: RepeatScope;
}

export interface ResolvedElement {
  id: string;
  type: string;
  element: UIElement;
  /** Props with their expressions resolved */
  props: Record<string, unknown>;
  /** Props bound two-way: the state path each writes to */
  bindings: Record<string, string>;
  /** The elements in its default slot (`children`) */
  children: Placed[];
  /** The elements in its named slots */
  slots: Record<string, Placed[]>;
  scope?: RepeatScope;
}

/** A repeat item's key among its siblings: its `repeat.key` field, else its index */
const itemKey = (item: unknown, key: string | undefined, index: number): string => {
  if (key && item && typeof item === 'object') {
    const value = (item as Record<string, unknown>)[key];
    if (typeof value === 'string' || typeof value === 'number') return String(value);
  }
  return String(index);
};

const place = (ids: readonly string[], scope?: RepeatScope, prefix = ''): Placed[] =>
  ids.map((id) => ({ id, key: `${prefix}${id}`, ...(scope ? { scope } : {}) }));

/**
 * The elements a repeat places: its children once per item of the array at `repeat.statePath`,
 * keeping only items its `visible` condition over `$item` lets through
 */
function repeated(
  element: UIElement,
  ctx: PropResolutionContext,
  scope: RepeatScope | undefined
): Placed[] {
  const repeat = element.repeat;
  if (!repeat) return [];
  const path = resolveRepeatStatePath(repeat.statePath, scope?.basePath);
  if (path === undefined) return [];
  const items = getByPath(ctx.stateModel, path);
  if (!Array.isArray(items)) return [];
  const { itemFilter } = splitRepeatVisibility(element.visible, ctx.directives);
  return items.flatMap((item, index) => {
    const inner: RepeatScope = {
      item,
      index,
      basePath: resolveRepeatItemStatePath(path, index),
    };
    if (itemFilter !== undefined) {
      const shown = evaluateVisibility(itemFilter, {
        ...ctx,
        repeatItem: item,
        repeatIndex: index,
        repeatBasePath: inner.basePath,
      });
      if (!shown) return [];
    }
    return place(element.children ?? [], inner, `${itemKey(item, repeat.key, index)}:`);
  });
}

/** Whether an element's `visible` shows it now (`ctx`: the runtime's context, in its repeat) */
export const isShown = (visible: UIElement['visible'], ctx: PropResolutionContext): boolean =>
  visible === undefined || evaluateVisibility(visible, ctx);

/**
 * The element `id` of `spec` now; `undefined` when it doesn't exist or is hidden. `ctx` is the
 * runtime's context for `scope` (its state, functions and the repeat it is in). `bind`: props the
 * app binds to a state path itself, over what the spec says (`null` while nothing is there)
 */
export function resolveElement(
  spec: Spec,
  id: string,
  ctx: PropResolutionContext,
  scope?: RepeatScope,
  bind: Readonly<Record<string, string>> = {}
): ResolvedElement | undefined {
  const element = spec.elements[id];
  if (!element) return undefined;
  // A repeat's condition over `$item` filters its items; the rest decides the container
  const { container } = element.repeat
    ? splitRepeatVisibility(element.visible, ctx.directives)
    : { container: element.visible };
  if (!isShown(container, ctx)) return undefined;
  const raw = (element.props ?? {}) as Record<string, unknown>;
  const props = resolveElementProps(raw, ctx);
  const bindings = resolveBindings(raw, ctx) ?? {};
  for (const [name, path] of Object.entries(bind)) {
    props[name] = getByPath(ctx.stateModel, path) ?? null;
    bindings[name] = path;
  }
  return {
    id,
    type: element.type,
    element,
    props,
    bindings,
    children: element.repeat ? repeated(element, ctx, scope) : place(element.children ?? [], scope),
    slots: Object.fromEntries(
      Object.entries(element.slots ?? {}).map(([slot, ids]) => [slot, place(ids, scope)])
    ),
    ...(scope ? { scope } : {}),
  };
}
