/**
 * @stufftr/react - A React wrapper of a registered component (#698, Q14): its element, loaded by
 * its id from the component registry (`loadComponent`, so a page loads only the elements it
 * uses), its props set as the element's properties (objects and arrays too, not attributes), and
 * its DOM events as `on…` props. `className`, `slot`, `id`, `style` and `children` stay React's.
 */

import { loadComponent } from '@stufftr/plugins/components';
import '@stufftr/web/components';
import { setGivenProperties } from '@stufftr/web/element-props';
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

/** The props as the element's properties, without React's own and the event handlers */
const elementProps = (props: object, events: Record<string, string>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(props).filter(([name]) => !REACT_PROPS.has(name) && !(name in events))
  );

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
    // The props given last, so a prop left out gets the element's own value back
    const given = useRef(new Map<string, unknown>());
    useImperativeHandle(ref, () => element.current as ElementOf<P>);

    useEffect(() => {
      void (typeof load === 'string' ? loadComponent(load) : load());
    }, []);

    // Properties before the element draws (it upgrades with them once loaded)
    useLayoutEffect(() => {
      const target = element.current;
      if (!target) return;
      // A prop left out gets the element's own default, as in <str-render> (#705); the others are
      // set on every render, as React sets a DOM element's
      setGivenProperties(
        target,
        elementProps(props, events),
        given.current,
        (name, value) => Reflect.set(target, name, value),
        () => false
      );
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
