/**
 * What a `StrPost` draws again inside it when its own settings change: the field frames and the
 * posts drawn in it read them from around them (`postsAround`)
 */

import type { StrRender } from './renderElement';

type Drawn = Element & { requestUpdate(): void };

/** Settings the posts drawn inside read */
const READ_INSIDE = ['format', 'publishNote', 'schedule', 'drafts', 'uploadLater', 'standards'];

/** The `<str-render>` in the post, or in its card, once drawn */
const renderIn = (post: Element): StrRender | null | undefined =>
  post.shadowRoot?.querySelector('str-render');

const drawnIn = (root: ParentNode | null | undefined, name: string): Drawn[] => [
  ...((root?.querySelectorAll(name) ?? []) as Iterable<Drawn>),
];

/** The field frames drawn in the post, and in the post page it draws itself */
export const framesIn = (post: Element): Drawn[] => [
  ...drawnIn(post, 'str-field-frame'),
  ...drawnIn(renderIn(post)?.shadowRoot, 'str-field-frame'),
];

/** Draws again what reads the post's changed settings */
export function redrawInside(post: Element, changed: ReadonlyMap<string, unknown>): void {
  const was = (name: string) => changed.has(name) && changed.get(name) !== undefined;
  // The first pick too: the format was unset before (#744)
  if (was('hideEmpty') || was('hideFields') || changed.has('format')) {
    for (const frame of framesIn(post)) frame.requestUpdate();
  }
  const render = renderIn(post);
  // Turned on: the values as they are checked now
  if (changed.has('standards')) render?._warnStandards?.();
  if (READ_INSIDE.some((name) => changed.has(name))) {
    for (const inner of drawnIn(render?.shadowRoot, 'str-post')) inner.requestUpdate();
  }
}
