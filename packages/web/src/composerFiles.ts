/**
 * Files into a composer or a composed `StrPost` from outside it: shared from another app
 * (`@stufftr/pwa`), or the page's own drop zone. They go to the composer's first field that takes files (a field input
 * with an `addFiles` method, like the media field's), as if the user dropped them there.
 */

type FileTaker = Element & { addFiles: (files: File[]) => Promise<void> | void };

const takesFiles = (element: Element): element is FileTaker =>
  typeof (element as Partial<FileTaker>).addFiles === 'function';

/** The first element taking files, in `root` and the shadow roots inside it */
const findFileTaker = (root: ParentNode): FileTaker | undefined => {
  for (const element of root.querySelectorAll('*')) {
    if (takesFiles(element)) return element;
    const inner = element.shadowRoot ? findFileTaker(element.shadowRoot) : undefined;
    if (inner) return inner;
  }
  return undefined;
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
  await (composer as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete;
  // Its own form, else fields placed inside it (a `StrPost` in a spec)
  const find = () =>
    (composer.shadowRoot && findFileTaker(composer.shadowRoot)) || findFileTaker(composer);
  let taker = find();
  for (let waited = 0; !taker && waited < waitMs; waited += 100) {
    await pause(100);
    taker = find();
  }
  if (!taker) return false;
  await taker.addFiles(files);
  return true;
}
