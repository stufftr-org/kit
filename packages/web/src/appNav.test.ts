// @vitest-environment happy-dom
import { registerMenuEntries, registerMenuSearch } from '@stufftr/plugins/menu';
import type { StrTree } from '@stufftr/ui/web/tree';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type NavPage, navKey, type StrAppNav } from './appNav';
import './appNav';

const page = (name: string, sections: Record<string, string>, component?: string): NavPage => ({
  id: name.toLowerCase(),
  manifest: {
    id: name,
    version: '1.0.0',
    metadata: { name },
    body: [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'page',
          elements: {
            page: { type: 'StrStack', props: {}, children: Object.keys(sections) },
            ...Object.fromEntries(
              Object.entries(sections).map(([id, label]) => [
                id,
                { type: 'StrSection', props: { label }, children: component ? ['own'] : [] },
              ])
            ),
            ...(component ? { own: { type: component, props: {}, children: [] } } : {}),
          },
        },
      },
    ],
  },
});

const stops: Array<() => void> = [];
afterEach(() => {
  document.body.replaceChildren();
  for (const stop of stops.splice(0)) stop();
});

async function show(set: Partial<StrAppNav>) {
  const nav = Object.assign(document.createElement('str-app-nav') as StrAppNav, set);
  document.body.append(nav);
  await expect.poll(() => nav._menus.size).toBe(set.pages?.length);
  await nav.updateComplete;
  const trees = () => [...(nav.shadowRoot?.querySelectorAll<StrTree>('str-tree') ?? [])];
  const heard = (name: string) => {
    const listener = vi.fn();
    nav.addEventListener(name, (e) => listener((e as CustomEvent).detail));
    return listener;
  };
  return { nav, trees, heard };
}

const gigs = page('Gigs', { month: 'This month', venues: 'Venues' });
const wiki = page('Wiki', { beers: 'Beers', maps: 'Maps' });

describe('<str-app-nav>', () => {
  it('shows pages with their sections, and tells what the user opens', async () => {
    const { nav, trees, heard } = await show({ pages: [gigs, wiki] });
    expect(trees()).toHaveLength(1);
    expect(trees()[0]?.items).toMatchObject([
      { label: 'Gigs', folded: true, children: [{ label: 'This month' }, { label: 'Venues' }] },
      { label: 'Wiki', children: [{ label: 'Beers' }, { label: 'Maps' }] },
    ]);
    const opened = heard('str-menu-open');
    trees()[0]?.dispatchEvent(
      new CustomEvent('str-select', { detail: { selected: navKey('gigs', 'venues') } })
    );
    expect(opened).toHaveBeenCalledWith({ page: 'gigs', section: 'venues' });
    nav.selected = { page: 'gigs', section: 'venues' };
    await nav.updateComplete;
    expect(trees()[0]?.selected).toBe(navKey('gigs', 'venues'));
    expect(trees()[0]?.items[0]?.folded).toBe(false);
  });

  it("shows a component's own entries where its section is, and opens what is picked there", async () => {
    stops.push(
      registerMenuEntries({
        id: 'str-machines',
        tagName: 'test-machines',
        header: 'test-new',
        event: 'machine-pick',
        count: { event: 'machine-waits', read: (detail) => detail as number },
        picked: (detail) => (detail as { id: string }).id,
      })
    );
    const { nav, trees, heard } = await show({
      pages: [page('Machines', { all: 'All' }, 'StrMachines'), gigs],
      entryProps: { 'str-machines': { store: 'mine' } },
      selected: { page: 'machines', item: 'm1' },
    });
    const own = nav.shadowRoot?.querySelector('test-machines') as HTMLElement;
    expect(own).toMatchObject({ store: 'mine', selected: 'm1', query: '' });
    expect(nav.shadowRoot?.querySelector('.line test-new')).toBeTruthy();
    // Its one section is the page: one line for both
    expect(nav.shadowRoot?.querySelector('.name')?.textContent?.trim()).toBe('Machines');
    expect(trees()).toHaveLength(1);
    const opened = heard('str-menu-open');
    own.dispatchEvent(new CustomEvent('machine-pick', { detail: { id: 'm2' } }));
    expect(opened).toHaveBeenCalledWith({ page: 'machines', item: 'm2' });
    own.dispatchEvent(new CustomEvent('machine-waits', { detail: 3 }));
    const badge = () => nav.shadowRoot?.querySelector('.str-badge')?.textContent;
    await nav.updateComplete;
    expect(badge()).toBeUndefined();
    nav._fold(navKey('machines'), true);
    await nav.updateComplete;
    expect(badge()).toBe('3');
    expect(own.isConnected).toBe(true);
    nav._type('m2');
    await nav.updateComplete;
    expect(nav.shadowRoot?.querySelector('test-machines')).toBe(own);
    expect(own).toMatchObject({ query: 'm2' });
  });

  it('shows what a component has pinned at the top too, and one page as a flat list', async () => {
    stops.push(
      registerMenuEntries({
        id: 'str-machines',
        tagName: 'test-machines',
        event: 'machine-pick',
        picked: (detail) => (detail as { id: string }).id,
        pins: {
          only: { pins: 'only' },
          rest: { pins: 'none' },
          event: 'machine-pins',
          read: (detail) => detail as number,
        },
      })
    );
    // Without a manifest: the components' entries are named
    const page = { id: 'mine', label: 'Machines', entries: ['str-machines'] };
    const nav = Object.assign(document.createElement('str-app-nav') as StrAppNav, {
      pages: [page],
    });
    document.body.append(nav);
    await nav.updateComplete;
    const own = () => [...(nav.shadowRoot?.querySelectorAll<HTMLElement>('test-machines') ?? [])];
    expect(own()).toMatchObject([{ pins: 'only' }, { pins: 'none' }]);
    expect(own()[0]?.closest('[hidden]')).toBeTruthy();
    own()[1]?.dispatchEvent(new CustomEvent('machine-pins', { detail: 1 }));
    await nav.updateComplete;
    expect(own()[0]?.closest('[hidden]')).toBeNull();

    const flat = Object.assign(document.createElement('str-app-nav') as StrAppNav, {
      flat: true,
      pages: [page],
    });
    document.body.append(flat);
    await flat.updateComplete;
    expect(flat.shadowRoot?.querySelectorAll('test-machines')).toHaveLength(1);
    expect(flat.shadowRoot?.querySelector('h2')?.textContent).toBe('Machines');
    expect(flat.shadowRoot?.querySelector('str-menu-button')).toBeNull();
  });

  it('pins, folds and filters', async () => {
    const { nav, trees, heard } = await show({ pages: [gigs, wiki] });
    const pinned = heard('str-menu-pin');
    const key = navKey('wiki', 'beers');
    trees()[0]?.dispatchEvent(
      new CustomEvent('str-tree-action', { detail: { id: key, action: 'str-pin' } })
    );
    expect(pinned).toHaveBeenCalledWith({ pinned: [key] });
    await nav.updateComplete;
    expect(trees()[0]?.items).toMatchObject([{ label: 'Beers', note: 'Wiki', children: [] }]);
    const folded = heard('str-menu-fold');
    trees()[1]?.dispatchEvent(
      new CustomEvent('str-fold', { detail: { id: navKey('wiki'), folded: false } })
    );
    expect(folded).toHaveBeenCalledWith({ folded: { [navKey('wiki')]: false } });
    nav._type('ven');
    await nav.updateComplete;
    expect(trees()).toHaveLength(1);
    expect(trees()[0]?.items).toMatchObject([
      { label: 'Gigs', folded: false, children: [{ label: 'Venues' }] },
    ]);
  });

  it('shows the sections the open page really has, without reading it again', async () => {
    const { nav, trees } = await show({ pages: [gigs] });
    const before = nav._menus;
    nav.pages = [
      {
        ...gigs,
        sections: [
          { id: 'month', label: 'December' },
          { id: 'late', label: 'Late', parent: 'month' },
          { id: 'mine', label: 'My gigs' },
        ],
      },
    ];
    await nav.updateComplete;
    await nav.updateComplete;
    expect(trees()[0]?.items[0]?.children).toMatchObject([
      { label: 'December', children: [{ label: 'Late' }] },
      { label: 'My gigs' },
    ]);
    expect(nav._menus).toBe(before);
  });

  it('searches beyond the menu only when pressed', async () => {
    const search = vi.fn(async () => [{ id: 'ann', label: 'Ann', note: 'ann@example.com' }]);
    stops.push(registerMenuSearch({ id: 'people', label: 'People', search }));
    const { nav, heard } = await show({ pages: [gigs] });
    nav._type('ann');
    await nav.updateComplete;
    expect(search).not.toHaveBeenCalled();
    nav.shadowRoot?.querySelector<HTMLElement>('.searches button')?.click();
    await expect.poll(() => nav.shadowRoot?.querySelector('.found')?.textContent).toContain('Ann');
    expect(search).toHaveBeenCalledWith('ann');
    const found = heard('str-menu-found');
    nav.shadowRoot?.querySelector<HTMLElement>('.found')?.click();
    expect(found).toHaveBeenCalledWith({
      search: 'people',
      result: { id: 'ann', label: 'Ann', note: 'ann@example.com' },
    });
  });
});
