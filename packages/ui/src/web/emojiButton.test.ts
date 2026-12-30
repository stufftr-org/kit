// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import './emojiButton';

it('<str-emoji-button> opens the picker, gives on what was picked and closes', async () => {
  const button = document.createElement('str-emoji-button');
  button.label = 'Other reaction';
  document.body.append(button);
  await button.updateComplete;
  const root = button.renderRoot;
  const press = root.querySelector('button');
  expect(press?.getAttribute('aria-label')).toBe('Other reaction');
  expect(root.querySelector('str-emoji-picker')).toBeNull();

  press?.click();
  await button.updateComplete;
  const picked: unknown[] = [];
  button.addEventListener('str-emoji', (e) => picked.push((e as CustomEvent).detail));
  root
    .querySelector('str-emoji-picker')
    ?.dispatchEvent(new CustomEvent('str-emoji', { detail: { emoji: '🚀' } }));
  await button.updateComplete;
  expect(picked).toEqual([{ emoji: '🚀' }]);
  expect(root.querySelector('str-emoji-picker')).toBeNull();
  button.remove();
});
