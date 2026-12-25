/**
 * `@stufftr/ui`'s elements in JSX: React 19 sets each prop as the element's property when it has
 * one (objects too, once the element is defined: `useDefined`), and `on<event-name>` listens to
 * that event, e.g. `onstr-select`. The elements' own types come from the package
 * (`HTMLElementTagNameMap`).
 */

import type {} from '@stufftr/ui/web/confirm-dialog';
import type {} from '@stufftr/ui/web/copy';
import type {} from '@stufftr/ui/web/segmented';
import type {} from '@stufftr/ui/web/tabs';
import type {} from '@stufftr/ui/web/theme-editor';
import type { HTMLAttributes, Key, Ref } from 'react';

type ElementProps<E extends HTMLElement> = Partial<Omit<E, keyof HTMLElement>> &
  HTMLAttributes<E> & {
    key?: Key;
    ref?: Ref<E>;
    [event: `on${string}-${string}`]: ((event: CustomEvent) => void) | undefined;
  };

type Tags =
  | 'str-confirm-dialog'
  | 'str-copy'
  | 'str-segmented'
  | 'str-tabs'
  | 'str-section'
  | 'str-theme-editor';

type UiElements = { [Tag in Tags]: ElementProps<HTMLElementTagNameMap[Tag]> };

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends UiElements {}
  }
}
