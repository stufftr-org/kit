/**
 * @stufftr/json-render-lit/web - What the drawing needs to know of a component: the props its
 * element takes, and the DOM event each of its events and bound props comes with.
 */

import type { ValidationCheck } from '@json-render/core';

/** What every component says, however its element is chosen */
export interface DrawnComponent {
  /**
   * The props its element takes; others never reach it, so a spec can't set what the component
   * doesn't offer (`innerHTML`)
   */
  props: readonly string[];
  /** Props set as attributes; the others are set as properties */
  attributes?: readonly string[];
  /** The DOM event of each of its events and bound props, by name (`press` → `click`) */
  events: Readonly<Record<string, string>>;
  /**
   * Props that take private values, and make the state path they are bound to private: nothing
   * else in the spec gets what is there (`SpecRuntime.keepPrivate`)
   */
  private?: readonly string[];
  /** Loads the element's code; called before the first one is drawn */
  load?: () => Promise<unknown>;
}

/** What `properties` may use besides the props */
export interface PropertiesContext {
  /** The element's id in the spec */
  id: string;
  /** The state now (read only) */
  state: Readonly<Record<string, unknown>>;
  /** Its value's failed `checks`, once checked */
  errors: readonly string[];
}

/** A component of `<json-render>`: a custom element (or a plain one) and how a spec drives it */
export interface JsonRenderComponent extends DrawnComponent {
  /** The element that draws it, e.g. `my-card` */
  tagName: string;
  /** A bound prop's new value from its event: default the event's `detail[<prop>]` */
  outputValue?: (prop: string, event: Event) => unknown;
  /**
   * The element's properties for the props given: default the same names, and `errors` (its
   * value's failed checks) where `props` lists it
   */
  properties?: (
    props: Readonly<Record<string, unknown>>,
    context: PropertiesContext
  ) => Record<string, unknown>;
}

/** Finds the component of an element type */
export type ComponentLookup<C extends DrawnComponent = JsonRenderComponent> = (
  type: string
) => C | undefined;

/** Only the props a component takes */
export const knownProps = (
  component: DrawnComponent,
  props: Readonly<Record<string, unknown>>
): Record<string, unknown> =>
  Object.fromEntries(
    component.props.filter((name) => Object.hasOwn(props, name)).map((name) => [name, props[name]])
  );

/** An event's value of a bound prop: `detail[prop]` */
export function detailValue(prop: string, event: Event): unknown {
  const detail: unknown = (event as CustomEvent).detail;
  return detail !== null && typeof detail === 'object' ? Reflect.get(detail, prop) : undefined;
}

/** An element's `checks`, when its value is bound and it has any */
export function checksOf(
  valuePath: string | undefined,
  props: unknown
): ValidationCheck[] | undefined {
  const checks = (props as { checks?: unknown } | undefined)?.checks;
  return valuePath !== undefined && Array.isArray(checks) && checks.length > 0
    ? (checks as ValidationCheck[])
    : undefined;
}
