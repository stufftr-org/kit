// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './tree';
import type { StrTree } from './tree';

afterEach(() => document.body.replaceChildren());

async function tree() {
  const el = document.createElement('str-tree') as StrTree;
  el.label = 'Elements';
  el.items = [
    {
      id: 'root',
      label: 'page (StrStack)',
      children: [
        {
          id: 'feed',
          label: 'feed (StrFeed)',
          note: 'start',
          badges: [{ text: '1', tone: 'warning', title: 'Not standard' }],
        },
      ],
    },
  ];
  el.selected = 'root';
  document.body.append(el);
  await el.updateComplete;
  return el;
}

// Ignite UI doesn't load in happy-dom: these check the list it shows until then
describe('<str-tree>', () => {
  it('shows the items nested, with notes and badges, the picked one current', async () => {
    const el = await tree();
    const buttons = [...(el.shadowRoot?.querySelectorAll('button') ?? [])];
    expect(buttons.map((b) => b.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'page (StrStack)',
      'start feed (StrFeed) 1: Not standard',
    ]);
    expect(buttons.map((b) => b.getAttribute('aria-current'))).toEqual(['true', 'false']);
    expect(el.shadowRoot?.querySelector('nav')?.getAttribute('aria-label')).toBe('Elements');
  });

  it('fires str-select for another item, and deselects on a second click or Esc', async () => {
    const el = await tree();
    const seen: unknown[] = [];
    el.addEventListener('str-select', (e) => seen.push((e as CustomEvent).detail));
    const feed = () => [...(el.shadowRoot?.querySelectorAll('button') ?? [])][1];
    feed()?.click();
    await el.updateComplete;
    feed()?.click();
    await el.updateComplete;
    expect(seen).toEqual([{ selected: 'feed' }, { selected: '' }]);
    feed()?.click();
    el.shadowRoot
      ?.querySelector('nav')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(seen.at(-1)).toEqual({ selected: '' });
    expect(el.selected).toBe('');
  });

  it('offers "+" on an item that holds others (UI finding 7 on #691)', async () => {
    const el = await tree();
    el.items = [{ ...el.items[0], id: 'root', label: 'page', addable: true }];
    await el.updateComplete;
    const add = el.shadowRoot?.querySelector<HTMLButtonElement>('button.add');
    expect(el.shadowRoot?.querySelectorAll('button.add')).toHaveLength(1);
    expect(add?.getAttribute('aria-label')).toBe('Add to page');
    const added: unknown[] = [];
    el.addEventListener('str-tree-add', (e) => added.push((e as CustomEvent).detail));
    add?.click();
    expect(added).toEqual([{ id: 'root' }]);
  });
});
