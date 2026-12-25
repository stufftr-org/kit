import type { StrKeptPlace as StrKeptPlaceElement } from '@stufftr/local/web/kept-place';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onChange: 'str-kept-place-change' } as const;

/** Where a page's community values go: "Shared with: <group> ▾" (`value`) */
export const StrKeptPlace: StrComponent<StrKeptPlaceElement, typeof EVENTS> = strComponent<
  StrKeptPlaceElement,
  typeof EVENTS
>('str-kept-place', () => import('@stufftr/local/web/kept-place'), EVENTS);
