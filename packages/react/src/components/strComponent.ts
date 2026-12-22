/**
 * @stufftr/react - A React wrapper of a registered component (#698, Q14): its element, loaded by
 * its id from the component registry (`loadComponent`, so a page loads only the elements it
 * uses), its props set as the element's properties (objects and arrays too, not attributes), and
 * its DOM events as `on…` props. `className`, `slot`, `id`, `style` and `children` stay React's.
 */

import { loadComponent } from '@stufftr/plugins/components';
import '@stufftr/web/components';
import {
  type CSSProperties,
  createElement,
  type ForwardRefExoticComponent,
  forwardRef,
  type ReactNode,
  type RefAttributes,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';

/** What every wrapper takes besides the element's own properties and events */
export interface StrComponentBaseProps {
  className?: string;
  slot?: string;
  id?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

type EventHandlers<E extends Record<string, string>> = {
  [K in keyof E]?: (event: CustomEvent) => void;
};

/** An element's own public properties: not `HTMLElement`'s, not its internal ones (`_…`), no methods */
type ElementProps<P> = {
  [K in keyof P as K extends keyof HTMLElement
    ? never
    : K extends `_${string}`
      ? never
      : P[K] extends (...args: never[]) => unknown
        ? never
        : K]?: P[K];
};

export type StrComponentProps<P, E extends Record<string, string>> = ElementProps<P> &
  EventHandlers<E> &
  StrComponentBaseProps;

/** The element a wrapper's `ref` gets */
type ElementOf<P> = P extends HTMLElement ? P : HTMLElement;

/** A wrapper as `strComponent` makes it; its `ref` is the element */
export type StrComponent<
  P,
  E extends Record<string, string> = Record<never, string>,
> = ForwardRefExoticComponent<StrComponentProps<P, E> & RefAttributes<ElementOf<P>>>;

const REACT_PROPS = new Set(['className', 'slot', 'id', 'style', 'children']);

/**
 * The props as the element's properties; `defaults` keeps each one's value from before it was
 * first set, and a prop left out since gets it back (#705 review)
 */
function setProperties(
  target: Record<string, unknown>,
  props: object,
  events: Record<string, string>,
  defaults: Map<string, unknown>
): void {
  const given = new Set<string>();
  for (const [name, value] of Object.entries(props)) {
    if (REACT_PROPS.has(name) || name in events) continue;
    given.add(name);
    if (!defaults.has(name)) defaults.set(name, target[name]);
    target[name] = value;
  }
  for (const [name, value] of defaults) {
    if (given.has(name)) continue;
    target[name] = value;
    defaults.delete(name);
  }
}

/**
 * A wrapper of the element `tagName`, loaded by its component id in the registry (or by a loader,
 * for an element that isn't a component): `events` maps its `on…` props to the element's DOM
 * events, e.g. `{ onPublished: 'str-post-published' }`
 */
export function strComponent<
  P extends object,
  E extends Record<string, string> = Record<never, string>,
>(
  tagName: string,
  load: string | (() => Promise<unknown>),
  events: E = {} as E
): StrComponent<P, E> {
  const component = forwardRef<ElementOf<P>, StrComponentProps<P, E>>((props, ref) => {
    const element = useRef<ElementOf<P>>(null);
    // The element's own value of each property this wrapper set, from before it set it
    const defaults = useRef(new Map<string, unknown>());
    useImperativeHandle(ref, () => element.current as ElementOf<P>);

    useEffect(() => {
      void (typeof load === 'string' ? loadComponent(load) : load());
    }, []);

    // Properties before the element draws (it upgrades with them once loaded)
    useLayoutEffect(() => {
      const target = element.current as unknown as Record<string, unknown> | null;
      if (!target) return;
      setProperties(target, props, events, defaults.current);
    });

    useEffect(() => {
      const target = element.current;
      if (!target) return;
      const listeners = Object.entries(events).flatMap(([prop, type]) => {
        const handler = (props as Record<string, unknown>)[prop];
        if (typeof handler !== 'function') return [];
        const listener = (event: Event) =>
          (handler as (e: CustomEvent) => void)(event as CustomEvent);
        target.addEventListener(type, listener);
        return [() => target.removeEventListener(type, listener)];
      });
      return () => {
        for (const remove of listeners) remove();
      };
    });

    const { className, slot, id: elementId, style, children } = props as StrComponentBaseProps;
    return createElement(
      tagName,
      { ref: element, className, slot, id: elementId, style },
      children
    );
  });
  component.displayName = tagName;
  return component as StrComponent<P, E>;
}
