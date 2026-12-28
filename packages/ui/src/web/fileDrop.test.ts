// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { takeDroppedFiles } from './fileDrop';

const drag = (name: string, files: File[]) => {
  const event = new Event(name, { bubbles: true, cancelable: true });
  return Object.assign(event, { dataTransfer: { types: files.length ? ['Files'] : [], files } });
};
const photo = new File(['x'], 'photo.png');

it('takes files dropped anywhere on the element, unless something inside took them', () => {
  const element = document.createElement('div');
  const inside = element.appendChild(document.createElement('div'));
  const take = vi.fn();
  let canTake = true;
  const stop = takeDroppedFiles(element, () => (canTake ? take : undefined));

  inside.dispatchEvent(drag('dragover', [photo]));
  expect(element.hasAttribute('drop-over')).toBe(true);
  inside.dispatchEvent(drag('drop', [photo]));
  expect(element.hasAttribute('drop-over')).toBe(false);
  expect(take).toHaveBeenCalledExactlyOnceWith([photo]);

  // Text dragged over it, and a chat that takes none: left to the browser
  expect(inside.dispatchEvent(drag('dragover', []))).toBe(true);
  canTake = false;
  expect(inside.dispatchEvent(drag('drop', [photo]))).toBe(true);
  canTake = true;

  inside.addEventListener('drop', (e) => e.preventDefault(), { once: true });
  inside.dispatchEvent(drag('drop', [photo]));
  stop();
  inside.dispatchEvent(drag('drop', [photo]));
  expect(take).toHaveBeenCalledOnce();
});
