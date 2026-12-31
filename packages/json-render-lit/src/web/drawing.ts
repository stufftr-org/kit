/**
 * @stufftr/json-render-lit/web/drawing - Draws a json-render spec with custom elements, inside an
 * element of the app's. Each element becomes the one its type's component names, with its
 * resolved props set as properties (or attributes, where the component says so); `children` and
 * named `slots` are placed inside it (`slot` attribute); a bound prop is written back when the
 * component's event for it comes; `on` runs actions.
 *
 * What an app does differently comes in through `DrawingOptions`: `<json-render>` is one use of
 * it, `@stufftr/web`'s `<str-render>` (posts, their fields and publishing) another.
 */

import {
  type ActionBinding,
  resolvePropValue,
  type Spec,
  type ValidationCheck,
} from '@json-render/core';
import { type Placed, type ResolvedElement, resolveElement } from '../resolve';
import type { RepeatScope, SpecRuntime } from '../runtime';
import { sameValue } from '../sameValue';
import { checksOf, type DrawnComponent, detailValue } from './components';
import { placeNodes, setAttribute } from './dom';
import type { DrawingMessages } from './drawingMessages';
import { setGivenProperties } from './elementProps';

/** Elements deeper than this aren't drawn */
export const MAX_DEPTH = 30;

/** Where an element is drawn */
export interface DrawnAt {
  spec: Spec;
  /** Its id in the spec */
  id: string;
  /** Its place in the tree: the keys from the root down to it */
  key: string;
  /** It is the spec's root */
  root: boolean;
  /** What the state it is in belongs to (`StateScope.kind`), '' the page's own */
  scope: string;
}

/** A state of its own for what is inside an element */
export interface StateScope<R extends SpecRuntime> {
  /** What its elements see as `DrawnAt.scope` */
  kind: string;
  /** Makes its state, once per place in the tree (the root's is the page's, given to `draw`) */
  create: () => R;
  /** Called each time before what is inside is drawn */
  enter?: (runtime: R) => void;
}

export interface DrawingOptions<C extends DrawnComponent, R extends SpecRuntime = SpecRuntime> {
  /** The component of an element type */
  component: (type: string) => C | undefined;
  /** The tag that draws a component now, for this element; none: nothing is drawn */
  tagName: (component: C, at: Pick<DrawnAt, 'spec' | 'id'>) => string | undefined;
  /** An element's properties for its resolved props; `errors`: its value's failed checks */
  properties: (
    component: C,
    resolved: ResolvedElement,
    context: { runtime: R; at: DrawnAt; errors: readonly string[] }
  ) => Record<string, unknown>;
  /** Draws the page again (`draw`): the state changed, or an element's code has loaded */
  redraw: () => void;
  messages: () => DrawingMessages;
  /** Props bound to a state path without the spec saying so */
  bind?: (component: C, at: DrawnAt) => Readonly<Record<string, string>>;
  /** Opens a state of its own for what is inside an element */
  scope?: (component: C, at: DrawnAt) => StateScope<R> | undefined;
  /** Its element draws what is inside it itself, where it is drawn; default no */
  drawsOwnChildren?: (component: C, at: DrawnAt) => boolean;
  /** A bound prop's new value from its event; default the event's `detail[<prop>]` */
  outputValue?: (component: C, prop: string, event: Event) => unknown;
  /** The actions an element's event runs; default what the spec's `on` says */
  actions?: (component: C, on: Readonly<Record<string, unknown>>, event: string) => ActionBinding[];
  /** Whether an event is the app's own control for its action (`RuntimeOptions.guard`) */
  isOwn?: (component: C, event: string) => boolean;
  /** An element's `checks` as they are registered */
  checks?: (checks: ValidationCheck[], valuePath: string) => ValidationCheck[];
  /** Whether a failed action was already told to the user, so the page doesn't say it again */
  isTold?: (error: unknown) => boolean;
  /** Called with each element made, before it is placed */
  created?: (element: Element) => void;
  /** Elements deeper than this aren't drawn (default `MAX_DEPTH`) */
  maxDepth?: number;
}

export interface Drawing<R extends SpecRuntime = SpecRuntime> {
  /** Draws `spec` in `parent`, reusing the elements drawn before; what is wrong with the page */
  draw: (parent: Element, spec: Spec, runtime: R) => string[];
  /** Forgets what was drawn: for another spec, or another runtime */
  reset: () => void;
  /** Forgets the states opened inside the page (`StateScope`) */
  dropScopes: () => void;
  /** The id in the spec of an element it drew; none for any other */
  idOf: (element: Element) => string | undefined;
  /** The elements drawn, by their place in the tree */
  readonly elements: ReadonlyMap<string, Element>;
  /** The states opened inside the page, by the place of the element that opened them */
  readonly scopes: ReadonlyMap<string, R>;
}

/** What a drawn element answers its events with: its spec element as last drawn */
interface Drawn<C, R> {
  id: string;
  component: C;
  runtime: R;
  on: Readonly<Record<string, unknown>>;
  bindings: Readonly<Record<string, string>>;
  scope?: RepeatScope;
  listening: Set<string>;
  /** Properties as last set, to set only what changed */
  given: Map<string, unknown>;
}

/** One drawing pass, and where in the tree it is */
interface Walk<R> {
  spec: Spec;
  issues: string[];
  /** Tree keys drawn in this pass */
  seen: Set<string>;
  runtime: R;
  scope: string;
  /** Element ids from the root down to here */
  ancestors: readonly string[];
}

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const specActions = (on: Readonly<Record<string, unknown>>, event: string): ActionBinding[] =>
  [on[event] ?? []].flat() as ActionBinding[];

export function createDrawing<C extends DrawnComponent, R extends SpecRuntime = SpecRuntime>(
  options: DrawingOptions<C, R>
): Drawing<R> {
  const elements = new Map<string, Element>();
  const scopes = new Map<string, R>();
  const drawnAs = new WeakMap<Element, Drawn<C, R>>();
  const loading = new Set<() => Promise<unknown>>();
  /** The latest failure of each action, by the element that ran it */
  const failures = new Map<string, string>();
  const maxDepth = options.maxDepth ?? MAX_DEPTH;
  const readValue = options.outputValue ?? ((_: C, prop, event) => detailValue(prop, event));
  let loopStopped = false;

  /** Writes a bound value back and checks it; a loop is reported once */
  const write = (runtime: R, path: string, value: unknown): void => {
    if (!runtime.set(path, value) && !loopStopped) {
      loopStopped = !runtime.isReadOnly(path);
      options.redraw();
    }
    runtime.validate(path);
  };

  const run = (drawn: Drawn<C, R>, event: string, binding: ActionBinding): void => {
    const key = `${event} ${binding.action} ${drawn.scope?.basePath ?? ''}`;
    // An action run again starts without its last failure
    failures.delete(key);
    const own = options.isOwn?.(drawn.component, event) ?? false;
    void drawn.runtime.execute(binding, drawn.scope, event, own).catch((error: unknown) => {
      if (!options.isTold?.(error))
        failures.set(key, options.messages().actionFailed(binding.action, reasonOf(error)));
      options.redraw();
    });
  };

  const handle = (element: Element, type: string, event: Event): void => {
    const drawn = drawnAs.get(element);
    // Not one that bubbled up from an element inside it
    if (!drawn || event.target !== element) return;
    const { component, bindings, on, runtime } = drawn;
    for (const [name, eventType] of Object.entries(component.events)) {
      if (eventType !== type) continue;
      const path = bindings[name];
      if (path !== undefined) write(runtime, path, readValue(component, name, event));
      const actions = options.actions?.(component, on, name) ?? specActions(on, name);
      for (const binding of actions) run(drawn, name, binding);
    }
  };

  /** Listens once for each DOM event the component's events come with */
  const listenTo = (element: Element, drawn: Drawn<C, R>): void => {
    for (const type of new Set(Object.values(drawn.component.events))) {
      if (drawn.listening.has(type)) continue;
      drawn.listening.add(type);
      element.addEventListener(type, (event) => handle(element, type, event));
    }
  };

  /**
   * Whether the component's element is there. Its code loads once in any case, as it may bring more
   * than the element (which may be there already), and a component registered anew loads its own
   */
  const isReady = (tag: string, component: C): boolean => {
    if (component.load && !loading.has(component.load)) {
      loading.add(component.load);
      void component.load().then(options.redraw, options.redraw);
    }
    return !component.load || !!customElements.get(tag);
  };

  /** The element drawn at `key` before, or a new one when there was none or another tag */
  const elementAt = (key: string, tag: string): Element => {
    const element = elements.get(key);
    if (element && element.localName === tag) return element;
    const created = document.createElement(tag);
    options.created?.(created);
    elements.set(key, created);
    return created;
  };

  /** Puts `nodes` in `parent` in order, removing the elements drawn there before and not now */
  const place = (parent: Element, nodes: Element[]): void =>
    placeNodes(parent, nodes, (child) => drawnAs.has(child));

  /** Sets the properties and attributes that changed; registers the checks of a bound value */
  const setProperties = (
    element: Element,
    drawn: Drawn<C, R>,
    resolved: ResolvedElement,
    at: DrawnAt
  ): void => {
    const { runtime, component, given } = drawn;
    const valuePath = resolved.bindings.value;
    const own = checksOf(valuePath, resolved.element.props);
    if (valuePath !== undefined && own)
      runtime.registerField(valuePath, { checks: options.checks?.(own, valuePath) ?? own });
    const errors = valuePath === undefined ? [] : (runtime.results()[valuePath]?.errors ?? []);
    const properties = options.properties(component, resolved, { runtime, at, errors });
    const attributes = new Set(component.attributes ?? []);
    const set = (name: string, value: unknown): void => {
      if (attributes.has(name)) setAttribute(element, name, value);
      else Reflect.set(element, name, value);
    };
    setGivenProperties(element, properties, given, set, sameValue);
  };

  /** The walk inside an element: in a state of its own when it opens one */
  const inside = (walk: Walk<R>, component: C, at: DrawnAt): Walk<R> => {
    const ancestors = [...walk.ancestors, at.id];
    const scope = options.scope?.(component, at);
    if (!scope) return { ...walk, ancestors };
    const runtime = at.root ? walk.runtime : (scopes.get(at.key) ?? scope.create());
    if (!at.root) scopes.set(at.key, runtime);
    scope.enter?.(runtime);
    return { ...walk, runtime, scope: scope.kind, ancestors };
  };

  /** The elements drawn in an element's default slot and named slots */
  const childNodes = (walk: Walk<R>, resolved: ResolvedElement, key: string): Element[] =>
    [
      ...resolved.children.map((child) => ({ child, path: key, slot: '' })),
      ...Object.entries(resolved.slots).flatMap(([slot, children]) =>
        children.map((child) => ({ child, path: `${key}#${slot}`, slot }))
      ),
    ].flatMap(({ child, path, slot }) => {
      const element = drawElement(walk, child, path);
      if (!element) return [];
      if (slot) element.setAttribute('slot', slot);
      else element.removeAttribute('slot');
      return [element];
    });

  /** The component of an element's type; an unknown type is an issue */
  const componentOf = (walk: Walk<R>, id: string): C | undefined => {
    const type = walk.spec.elements[id]?.type;
    if (type === undefined) return undefined;
    const component = options.component(type);
    if (!component) walk.issues.push(options.messages().unknownType(type));
    return component;
  };

  /** Keeps what an element is drawn as now, for its events */
  const keepDrawn = (
    element: Element,
    component: C,
    runtime: R,
    resolved: ResolvedElement
  ): Drawn<C, R> => {
    const before = drawnAs.get(element);
    const drawn: Drawn<C, R> = {
      id: resolved.id,
      component,
      runtime,
      on: (resolved.element.on ?? {}) as Record<string, unknown>,
      bindings: resolved.bindings,
      ...(resolved.scope ? { scope: resolved.scope } : {}),
      listening: before?.listening ?? new Set(),
      given: before?.given ?? new Map(),
    };
    drawnAs.set(element, drawn);
    listenTo(element, drawn);
    return drawn;
  };

  /**
   * The component's private props with what is really there; the paths they are bound to become
   * private before the element is there to write to them
   */
  const withPrivate = (
    { runtime }: Walk<R>,
    component: C,
    resolved: ResolvedElement
  ): ResolvedElement => {
    const written = (resolved.element.props ?? {}) as Record<string, unknown>;
    const names = (component.private ?? []).filter((name) => Object.hasOwn(written, name));
    if (names.length === 0) return resolved;
    for (const name of names) {
      const path = resolved.bindings[name];
      if (path !== undefined) runtime.keepPrivate(path);
    }
    const ctx = runtime.context(resolved.scope, true);
    const props = names.map((name) => [name, resolvePropValue(written[name], ctx)]);
    return { ...resolved, props: { ...resolved.props, ...Object.fromEntries(props) } };
  };

  const drawKnown = (walk: Walk<R>, placed: Placed, parent: string): Element | undefined => {
    const { spec, runtime } = walk;
    const { id, scope } = placed;
    const component = componentOf(walk, id);
    const tag = component && options.tagName(component, { spec, id });
    if (!component || !tag) return undefined;
    const key = `${parent}/${placed.key}`;
    const at = { spec, id, key, root: walk.ancestors.length === 0, scope: walk.scope };
    const bound = options.bind?.(component, at);
    const seen = resolveElement(spec, id, runtime.context(scope), scope, bound);
    if (!seen) return undefined;
    const resolved = withPrivate(walk, component, seen);
    if (!isReady(tag, component)) return undefined;
    walk.seen.add(key);
    const element = elementAt(key, tag);
    setProperties(element, keepDrawn(element, component, runtime, resolved), resolved, at);
    const drawsOwn = options.drawsOwnChildren?.(component, at) ?? false;
    place(element, drawsOwn ? [] : childNodes(inside(walk, component, at), resolved, key));
    return element;
  };

  /**
   * The element drawn for `placed` under `parent` (a tree path), or none. Drawing is tolerant: a
   * spec isn't checked here, so an element that can't be drawn is left out with an issue, and the
   * others are drawn
   */
  const drawElement = (walk: Walk<R>, placed: Placed, parent: string): Element | undefined => {
    if (walk.ancestors.includes(placed.id) || walk.ancestors.length >= maxDepth) {
      walk.issues.push(options.messages().tooDeep(placed.id));
      return undefined;
    }
    try {
      return drawKnown(walk, placed, parent);
    } catch (error) {
      walk.issues.push(options.messages().elementFailed(placed.id, reasonOf(error)));
      return undefined;
    }
  };

  return {
    draw: (parent, spec, runtime) => {
      const seen = new Set<string>();
      const walk: Walk<R> = { spec, issues: [], seen, runtime, scope: '', ancestors: [] };
      const root = drawElement(walk, { id: spec.root, key: spec.root }, '');
      place(parent, root ? [root] : []);
      for (const key of [...elements.keys()]) if (!seen.has(key)) elements.delete(key);
      for (const key of [...scopes.keys()]) if (!seen.has(key)) scopes.delete(key);
      return [
        ...walk.issues,
        ...failures.values(),
        ...(loopStopped ? [options.messages().loopStopped] : []),
      ];
    },
    reset: () => {
      elements.clear();
      scopes.clear();
      failures.clear();
      loopStopped = false;
    },
    dropScopes: () => scopes.clear(),
    idOf: (element) => drawnAs.get(element)?.id,
    elements,
    scopes,
  };
}
