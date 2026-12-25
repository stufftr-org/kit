/**
 * @stufftr/web/render - When `publish` runs (review on #705): from the post's own Publish (its
 * `submit`, through its checks) or the app's own call, as it is; from any other control a spec
 * draws (a button with a label of its own), only after the app's own question, which shows the
 * events it would sign, fields the page hides included, and again when the values changed since
 * (the page's own data may come while the question is open: what is signed is what was shown);
 * never from a control inside a post
 * being shown (view mode with `/host/event`: publishing would sign its author's values again).
 */

import type { RenderMode } from '@stufftr/render/components';
import type { Confirmation } from '@stufftr/render/runtime';
import { publishInputs, unsignedEvents } from './postJson';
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

export interface AskedPublish {
  /** `options.guard` of a post's runtime (see the module): whether an action runs */
  guard: (action: string, own: boolean) => Promise<boolean>;
  /**
   * Taken when a publish starts: whether its values are still those agreed to, asked before it
   * signs, once the files are uploaded. `unchanged` (always for the post's own Publish), else asks
   * again: `again` (read them again) or `no`. Each publish keeps its own, so another one started
   * meanwhile doesn't end the check
   */
  start: () => () => Promise<'unchanged' | 'again' | 'no'>;
}

/** Asking about a post's `publish`; `elementKey` names the `StrPost` element it would publish */
export function askedPublish(render: PublishGuardHost, elementKey?: () => string): AskedPublish {
  /** What the user agreed to sign, for the publish about to start; none for the post's own */
  let shown: string | undefined;
  const post = (): HTMLElement | undefined => {
    const element = elementKey ? render._elements.get(elementKey()) : undefined;
    return element instanceof HTMLElement ? element : undefined;
  };
  const inputs = () => publishInputs(post());

  /** Asks until the answer is about the values as they are then: those, or none for a no */
  const ask = async (before?: string): Promise<string | undefined> => {
    const m = render._m;
    let last = before;
    for (;;) {
      const now = inputs();
      const yes = await render._confirm({
        title: m.publishAskTitle,
        message: last === undefined ? m.publishAskMessage : m.publishAskAgain,
        confirmLabel: m.publishAskConfirm,
        detail: preview(post()),
      });
      if (!yes) return undefined;
      if (inputs() === now) return now;
      last = now;
    }
  };

  return {
    guard: async (action, own) => {
      if (action !== 'publish') return true;
      shown = undefined;
      if (own) return true;
      // A post being shown: its author's values, not the reader's to sign
      if (render._mode === 'view' && render.host?.event !== undefined)
        throw new Error(render._m.publishInView);
      shown = await ask();
      return shown !== undefined;
    },
    start: () => {
      let agreed = shown;
      shown = undefined;
      return async () => {
        if (agreed === undefined || inputs() === agreed) return 'unchanged';
        agreed = await ask(agreed);
        return agreed === undefined ? 'no' : 'again';
      };
    },
  };
}

/** A post's own Publish is its `submit`; any other control the spec draws is asked about */
export const isOwnPublish = (event: string, component: { scope?: string }): boolean =>
  event === 'submit' && component.scope === 'post';
