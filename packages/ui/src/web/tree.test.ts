// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './tree';
import type { StrMenuButton } from './menuButton';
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

  it('has a menu on an item with actions, which picks and folds nothing', async () => {
    const el = await tree();
    el.items = [
      { id: 'town', label: 'Town', group: true, actions: [{ id: 'mute', label: 'Mute' }] },
    ];
    await el.updateComplete;
    const menus = el.shadowRoot?.querySelectorAll('str-menu-button') ?? [];
    expect([...menus].map((m) => m.getAttribute('label'))).toEqual(['Options for Town']);
    const seen: unknown[] = [];
    for (const type of ['str-tree-action', 'str-select', 'str-fold'])
      el.addEventListener(type, (e) => seen.push([type, (e as CustomEvent).detail]));
    const inMenu = () => menus[0]?.shadowRoot?.querySelectorAll('button') ?? [];
    inMenu()[0]?.click();
    await (menus[0] as StrMenuButton).updateComplete;
    inMenu()[1]?.click();
    expect(seen).toEqual([['str-tree-action', { id: 'town', action: 'mute' }]]);
  });

  it('folds, adds up what is hidden, and does not pick a group', async () => {
    const el = await tree();
    const general = {
      id: 'general',
      label: 'general',
      count: 2,
      children: [{ id: 't', label: 'Thread', count: 1 }],
    };
    const items = (folded: boolean) => [
      {
        id: 'town',
        label: 'Town',
        picture: '',
        group: true,
        folded,
        children: [general, { id: 'music', label: 'music' }],
      },
    ];
    const seen: unknown[] = [];
    el.addEventListener('str-select', (e) => seen.push((e as CustomEvent).detail));
    el.addEventListener('str-fold', (e) => seen.push((e as CustomEvent).detail));
    const show = async (folded: boolean) => {
      el.items = items(folded);
      await el.updateComplete;
      return [...(el.shadowRoot?.querySelectorAll('button') ?? [])];
    };
    const words = (all: HTMLElement[]) =>
      all.map((b) => b.textContent?.replace(/\s+/g, ' ').trim());
    const open = await show(false);
    expect(words(open)).toEqual(['T Town', 'general 2', 'Thread 1', 'music']);
    open[0]?.click();
    expect(seen).toEqual([{ id: 'town', folded: true }]);
    const folded = await show(true);
    expect(words(folded)).toEqual(['T Town 3']);
    expect(folded[0]?.getAttribute('aria-expanded')).toBe('false');
    expect(folded[0]?.querySelector('[role=img]')?.getAttribute('aria-label')).toBe('3 new');
  });

  it('keeps the picked item with `required`', async () => {
    const el = await tree();
    el.required = true;
    await el.updateComplete;
    el.shadowRoot?.querySelector('button')?.click();
    el.shadowRoot
      ?.querySelector('nav')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.selected).toBe('root');
  });
});
