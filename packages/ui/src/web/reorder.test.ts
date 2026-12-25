// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './reorder';
import type { StrReorder } from './reorder';

const make = async (attrs = '') => {
  document.body.innerHTML = `<str-reorder item="Row 2" ${attrs}></str-reorder>`;
  const el = document.querySelector('str-reorder') as StrReorder;
  await el.updateComplete;
  return el;
};
const buttons = (el: StrReorder) => [...(el.shadowRoot?.querySelectorAll('button') ?? [])];

describe('<str-reorder>', () => {
  it('moves and removes through events, naming the item', async () => {
    const el = await make();
    const got: string[] = [];
    el.addEventListener('str-move', (e) => got.push(`move ${(e as CustomEvent).detail.by}`));
    el.addEventListener('str-remove', () => got.push('remove'));
    const [up, down, remove] = buttons(el);
    expect(up?.getAttribute('aria-label')).toBe('Move up: Row 2');
    up?.click();
    down?.click();
    remove?.click();
    expect(got).toEqual(['move -1', 'move 1', 'remove']);
  });

  it('disables ↑ on the first item and ↓ on the last, and can leave ✕ out', async () => {
    const el = await make('first last removable="false"');
    const all = buttons(el);
    expect(all).toHaveLength(2);
    expect(all.every((b) => b.disabled)).toBe(true);
  });
});
