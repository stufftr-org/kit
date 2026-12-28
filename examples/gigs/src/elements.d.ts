/**
 * stufftr's custom elements in JSX: React 19 sets each prop as the element's property when it
 * has one (objects and functions too), and `on<event-name>` listens to that event, e.g.
 * `onstr-post-published`. The elements' own types come from the packages
 * (`HTMLElementTagNameMap`).
 */

import type {} from '@stufftr/local/web';
import type {} from '@stufftr/local/web/relay-health';
import type {} from '@stufftr/local/web/storage';
import type {} from '@stufftr/local/web/sync';
import type {} from '@stufftr/plugin-venue/web';
import type {} from '@stufftr/pwa/web';
import type {} from '@stufftr/ui/web/copy';
import type {} from '@stufftr/ui/web/segmented';
import type {} from '@stufftr/web/render';
import type { HTMLAttributes, Ref } from 'react';

type ElementProps<E extends HTMLElement> = Partial<Omit<E, keyof HTMLElement>> &
  HTMLAttributes<E> & {
    ref?: Ref<E>;
    [event: `on${string}-${string}`]: ((event: CustomEvent) => void) | undefined;
  };

type Tags =
  | 'str-calendar-agenda'
  | 'str-calendar-event'
  | 'str-calendar-import'
  | 'str-post-feed'
  | 'str-post-install'
  | 'str-post'
  | 'str-post-offline'
  | 'str-post-outbox'
  | 'str-post-relay-health'
  | 'str-post-storage'
  | 'str-post-sync'
  | 'str-post-update'
  | 'str-embed'
  | 'str-copy'
  | 'str-segmented'
  | 'str-venue-input';

type NostrPostElements = { [Tag in Tags]: ElementProps<HTMLElementTagNameMap[Tag]> };

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends NostrPostElements {}
  }
}
