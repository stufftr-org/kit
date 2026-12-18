/**
 * An element of a dashboard (#458): its inputs set as properties, its outputs listened to
 *
 * Only inputs the component's contract names reach the element, so data from anyone can't set
 * `innerHTML` or a handler.
 */

import { sameValue } from '@stufftr/manifest/dashboardState';
import type { Component } from '@stufftr/plugins/components';

interface Placed {
  /** The properties set by the dashboard, as last given */
  given: Map<string, unknown>;
  /** What a property was before the dashboard set it */
  original: Map<string, unknown>;
  listening: Set<string>;
  component: Component;
  output: Readonly<Record<string, string>>;
  onOutput: (key: string, value: unknown) => void;
}

const placed = new WeakMap<Element, Placed>();

const has = (object: object, key: string): boolean => Object.keys(object).includes(key);

const contractNames = (component: Component): readonly string[] => {
  const { input } = component;
  const properties = typeof input === 'object' ? input.properties : undefined;
  return typeof properties === 'object' && properties !== null ? Object.keys(properties) : [];
};

/** The element's properties for a component's input */
export function elementProperties(
  component: Component,
  input: Readonly<Record<string, unknown>>
): Record<string, unknown> {
  const names = contractNames(component).filter((name) => has(input, name));
  const known = Object.fromEntries(names.map((name) => [name, input[name]]));
  return component.properties ? component.properties(known) : known;
}

function setProperties(element: Element, state: Placed, next: Record<string, unknown>): void {
  for (const [name, value] of Object.entries(next)) {
    if (state.given.has(name) && sameValue(state.given.get(name), value)) continue;
    if (!state.original.has(name)) state.original.set(name, Reflect.get(element, name));
    state.given.set(name, value);
    Reflect.set(element, name, value);
  }
  // An input no longer given (its state was cleared): as the element started
  for (const name of [...state.given.keys()]) {
    if (has(next, name)) continue;
    state.given.delete(name);
    Reflect.set(element, name, state.original.get(name));
  }
}

/** Passes an event's outputs on to the state keys they go to */
function handle(element: Element, type: string, event: Event): void {
  const state = placed.get(element);
  // Not one that bubbled up from a component inside it
  if (!state || event.target !== element) return;
  const detail: unknown = (event as CustomEvent).detail;
  if (typeof detail !== 'object' || detail === null) return;
  for (const [output, key] of Object.entries(state.output)) {
    const events = state.component.events ?? {};
    if (has(events, output) && events[output] === type) {
      state.onOutput(key, Reflect.get(detail, output));
    }
  }
}

/** Brings an element in line with its node; called on every render */
export function placeComponent(
  element: Element,
  component: Component,
  input: Readonly<Record<string, unknown>>,
  output: Readonly<Record<string, string>>,
  onOutput: (key: string, value: unknown) => void
): void {
  const before = placed.get(element);
  const state: Placed = {
    given: before?.given ?? new Map(),
    original: before?.original ?? new Map(),
    listening: before?.listening ?? new Set(),
    component,
    output,
    onOutput,
  };
  placed.set(element, state);
  for (const type of new Set(Object.values(component.events ?? {}))) {
    if (state.listening.has(type)) continue;
    state.listening.add(type);
    element.addEventListener(type, (event) => handle(element, type, event));
  }
  setProperties(element, state, elementProperties(component, input));
}
