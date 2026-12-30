// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import './live';

it('<str-markdown-live> puts an emoji at the end when the box was never entered, and tells it', async () => {
  const live = document.createElement('str-markdown-live');
  live.value = '**Hello** ';
  document.body.append(live);
  await live.updateComplete;
  const values: string[] = [];
  live.addEventListener('input', () => values.push(live.value));
  live.insert('👋');
  live.insert('!');
  expect(values).toEqual(['**Hello** 👋', '**Hello** 👋!']);
  live.remove();
});
