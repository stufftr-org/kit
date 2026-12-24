/**
 * @stufftr/web/render - When `publish` runs (review on #705): from the post's own Publish (its
 * `submit`, through its checks) or the app's own call, as it is; from any other control a spec
 * draws (a button with a label of its own), only after the app's own question, which shows the
 * events it would sign, fields the page hides included; never from a control inside a post
 * being shown (view mode with `/host/event`: publishing would sign its author's values again).
 */

import type { RenderMode } from '@stufftr/render/components';
import type { Confirmation } from '@stufftr/render/runtime';
import { unsignedEvents } from './postJson';
import type { RenderMessages } from './renderMessages';

/** What the guard reads of the `<str-render>` drawing the post */
export interface PublishGuardHost {
  readonly _mode: RenderMode;
  readonly host?: { event?: unknown };
  readonly _elements: ReadonlyMap<string, Element>;
  readonly _m: RenderMessages;
  _confirm: (confirmation: Confirmation) => Promise<boolean>;
}

/** What the user would sign, as text: the events, or why there are none yet */
const preview = (post: HTMLElement | undefined): string => {
  const built = post ? unsignedEvents(post) : { events: [] };
  return 'events' in built ? JSON.stringify(built.events, null, 2) : built.problems.join('\n');
};

/**
 * `options.guard` of a post's runtime (see the module): whether an action runs. `elementKey`
 * names the `StrPost` element whose values it would publish
 */
export const publishGuard =
  (render: PublishGuardHost, elementKey?: () => string) =>
  async (action: string, own: boolean): Promise<boolean> => {
    if (action !== 'publish' || own) return true;
    const m = render._m;
    // A post being shown: its author's values, not the reader's to sign
    if (render._mode === 'view' && render.host?.event !== undefined)
      throw new Error(m.publishInView);
    const post = elementKey ? render._elements.get(elementKey()) : undefined;
    return render._confirm({
      title: m.publishAskTitle,
      message: m.publishAskMessage,
      confirmLabel: m.publishAskConfirm,
      detail: preview(post instanceof HTMLElement ? post : undefined),
    });
  };
