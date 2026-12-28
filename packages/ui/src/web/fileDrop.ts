/**
 * Files dropped anywhere on an element: a chat, a post's form, a `<str-drop-zone>`. The innermost
 * that takes them gets them, and shows it (`drop-over`) while they are over it.
 */

import { css } from 'lit';

/** On the element while files that it takes are over it */
const OVER = 'drop-over';

// Module state: the drags an element further in already takes
const taken = new WeakSet<Event>();

const hasFiles = (e: DragEvent): boolean => !!e.dataTransfer?.types.includes('Files');

/** `taker` gives what takes the files now, or none. Returns the stop */
export function takeDroppedFiles(
  element: HTMLElement,
  taker: () => ((files: File[]) => void) | undefined
): () => void {
  const over = (e: DragEvent) => {
    const takes = !taken.has(e) && hasFiles(e) && !!taker();
    if (takes) {
      taken.add(e);
      e.preventDefault();
    }
    element.toggleAttribute(OVER, takes);
  };
  const leave = () => element.removeAttribute(OVER);
  const drop = (e: DragEvent) => {
    leave();
    const files = [...(e.dataTransfer?.files ?? [])];
    const take = e.defaultPrevented || files.length === 0 ? undefined : taker();
    if (!take) return;
    e.preventDefault();
    take(files);
  };
  element.addEventListener('dragover', over);
  element.addEventListener('dragleave', leave);
  element.addEventListener('drop', drop);
  return () => {
    leave();
    element.removeEventListener('dragover', over);
    element.removeEventListener('dragleave', leave);
    element.removeEventListener('drop', drop);
  };
}

export const fileDropStyles = css`
  :host([drop-over]) {
    outline: 2px dashed var(--str-color-primary);
    outline-offset: -4px;
  }
`;
