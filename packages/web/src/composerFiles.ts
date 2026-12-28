/**
 * Files into a composer or a composed `StrPost` from outside it: shared from another app
 * (`@stufftr/pwa`), or the page's own drop zone. They go to the composer's first field that takes files (a field input
 * with an `addFiles` method, like the media field's), as if the user dropped them there. And the
 * items of its menu, opened from outside it
 */

import { actionsAt } from '@stufftr/plugins/actions';
import type { NostrPostMenu } from './postMenu';
import { drawingRender, postValuesOf } from './render/postsAround';

type FileTaker = Element & { addFiles: (files: File[]) => Promise<void> | void };

const takesFiles = (element: Element): element is FileTaker =>
  typeof (element as Partial<FileTaker>).addFiles === 'function';

type Menu = Element & Pick<NostrPostMenu, 'openItem' | 'composer'>;

const isComposerMenu = (element: Element): element is Menu =>
  element.localName === 'str-post-menu' && !!(element as Partial<Menu>).composer;

/** The first element that `is` one, in `root` and the shadow roots inside it, but `outside`'s */
const findDeep = <T extends Element>(
  root: ParentNode,
  is: (element: Element) => element is T,
  outside?: string
): T | undefined => {
  for (const element of root.querySelectorAll('*')) {
    if (is(element)) return element;
    const { shadowRoot } = element;
    const inner =
      shadowRoot && element.localName !== outside ? findDeep(shadowRoot, is, outside) : undefined;
    if (inner) return inner;
  }
  return undefined;
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The first such element in a composer, waiting up to `waitMs` for it: its parts load on demand */
async function waitFor<T extends Element>(
  composer: HTMLElement,
  is: (element: Element) => element is T,
  waitMs: number
): Promise<T | undefined> {
  await (composer as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete;
  // Its own form, else fields placed inside it (a `StrPost` in a spec)
  const find = () =>
    (composer.shadowRoot && findDeep(composer.shadowRoot, is)) || findDeep(composer, is);
  let found = find();
  for (let waited = 0; !found && waited < waitMs; waited += 100) {
    await pause(100);
    found = find();
  }
  return found;
}

/**
 * Adds files to the composer's first field that takes them, waiting up to `waitMs` for it (a
 * field's code loads when its manifest uses it); false when there's none (the manifest has no
 * media field) or no files were given
 */
export async function addFilesToComposer(
  composer: HTMLElement,
  files: File[],
  waitMs = 5000
): Promise<boolean> {
  if (files.length === 0) return false;
  const taker = await waitFor(composer, takesFiles, waitMs);
  await taker?.addFiles(files);
  return !!taker;
}

/** The post drawn inside a composer once it has these values: its form is ready to be published */
export async function composerDrawn(
  composer: HTMLElement,
  values: Readonly<Record<string, unknown>>
): Promise<(HTMLElement & { _submit: () => void }) | undefined> {
  const isDrawn = (element: Element): element is HTMLElement & { _submit: () => void } =>
    element.localName === 'str-post' &&
    element !== composer &&
    Object.entries(values).every(
      ([id, value]) =>
        JSON.stringify(postValuesOf(drawingRender(element))[id]) === JSON.stringify(value)
    );
  return waitFor(composer, isDrawn, 5000);
}

/**
 * What takes files in one field: its input, or the button of a media field attached to its text.
 * Not that of a field inside it (a group's row), which has a frame of its own
 */
export const fileTakerOf = (frame: Element): FileTaker | undefined =>
  frame.shadowRoot ? findDeep(frame.shadowRoot, takesFiles, frame.localName) : undefined;

/** Whether the app has this item for composers' "⋯" menus, e.g. `ai-fill` */
export const hasComposerItem = (id: string): boolean =>
  actionsAt('composer-menu').some((action) => action.id === id);

/**
 * Opens an item of the composer's "⋯" menu (a package's action, e.g. `ai-fill`) from the page's
 * own button, with `properties` for its element (`{ text }`); false when the menu doesn't have it
 */
export async function openComposerItem(
  composer: HTMLElement,
  id: string,
  properties: object = {},
  waitMs = 5000
): Promise<boolean> {
  const menu = await waitFor(composer, isComposerMenu, waitMs);
  return (await menu?.openItem(id, properties)) ?? false;
}
