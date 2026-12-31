// @vitest-environment happy-dom
import {
  MANIFEST_SEARCH,
  type MenuEntry,
  registerMenuEntries,
  registerMenuSearch,
} from '@stufftr/plugins/menu';
import type { StrTree } from '@stufftr/ui/web/tree';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { type NavPage, navKey, type StrAppNav } from './appNav';
import { menuProperties } from './manifest';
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

// The menu loads this when it first draws: on a busy machine that takes longer than a poll waits
beforeAll(() => import('./pages'));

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

const STOP = { id: 'stop', label: 'Stop' };
const DETAILS = { id: 'details', label: 'Details' };

/** A pretend component with these entries */
function machines(entries: readonly MenuEntry[]) {
  const set = vi.fn();
  const act = vi.fn((_id: string, action: string) => action !== 'details');
  stops.push(
    registerMenuEntries({
      id: 'str-machines',
      header: 'test-new',
      panel: 'test-panel',
      source: () => ({ set, act, entries: () => entries, subscribe: () => () => undefined }),
    })
  );
  return { set, act };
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

  it("draws a component's own entries where its section is, and opens what is picked", async () => {
    const own = machines([
      { id: 'm1', label: 'Swap', detail: 'Waits for you', count: 1, actions: [STOP] },
      { id: 'm2', label: 'Import', quiet: true, count: 5 },
      { id: 'all', label: 'Group', group: true, children: [{ id: 'm3', label: 'Vote', count: 2 }] },
    ]);
    const { nav, trees, heard } = await show({
      pages: [page('Machines', { all: 'All' }, 'StrMachines'), gigs],
      entryProps: { 'str-machines': { store: 'mine' } },
      selected: { page: 'machines', item: 'm1' },
    });
    expect(own.set).toHaveBeenCalledWith({ store: 'mine' });
    expect(nav.shadowRoot?.querySelector('.line test-new')).toBeTruthy();
    // Its one section is the page: one line for both
    expect(nav.shadowRoot?.querySelector('.name')?.textContent?.trim()).toBe('Machines');
    const rows = () => [...(nav.shadowRoot?.querySelectorAll<HTMLElement>('.entry') ?? [])];
    expect(rows().map((r) => r.querySelector('.title')?.textContent)).toEqual(['Swap', 'Import']);
    expect(rows()[0]?.querySelector('[aria-current=true]')).toBeTruthy();
    // With what is in it as a tree; the other tree is the page beside it
    expect(trees().map((tree) => tree.items[0]?.label)).toEqual(['Group', 'Gigs']);

    const opened = heard('str-menu-open');
    rows()[1]?.querySelector('button')?.click();
    trees()[0]?.dispatchEvent(new CustomEvent('str-select', { detail: { selected: 'm3' } }));
    expect(opened.mock.calls).toEqual([
      [{ page: 'machines', item: 'm2' }],
      [{ page: 'machines', item: 'm3' }],
    ]);
    // Folded, its line counts what is in it, without what is quiet
    nav._fold(navKey('machines'), true);
    await nav.updateComplete;
    expect(rows()).toHaveLength(0);
    expect(nav.shadowRoot?.querySelector('.line .str-badge')?.textContent).toBe('3');
    nav._query = 'vote';
    await nav.updateComplete;
    expect(rows()).toHaveLength(0);
    expect(trees()[0]?.items).toMatchObject([{ label: 'Group', children: [{ label: 'Vote' }] }]);
  });

  it("runs an entry's action, or shows it in the component's panel", async () => {
    const own = machines([{ id: 'm1', label: 'Swap', actions: [STOP, DETAILS] }]);
    const { nav } = await show({ pages: [page('Machines', { all: 'All' }, 'StrMachines')] });
    const menu = nav.shadowRoot?.querySelector('.entry str-menu-button');
    const panel = () => nav.shadowRoot?.querySelector('test-panel') as { action?: unknown };
    const pick = (selected: string) =>
      menu?.dispatchEvent(new CustomEvent('str-select', { detail: { selected } }));
    pick('stop');
    await nav.updateComplete;
    expect(own.act).toHaveBeenCalledWith('m1', 'stop');
    expect(panel().action).toBeUndefined();
    pick('details');
    await nav.updateComplete;
    expect(panel().action).toEqual({ id: 'm1', action: 'details' });
  });

  it('shows pinned entries at the top and in their place, and one page as a flat list', async () => {
    machines([
      { id: 'new', label: 'New', time: 3 },
      { id: 'old', label: 'Old', time: 2, pinned: true },
      {
        id: 'all',
        label: 'Group',
        group: true,
        children: [{ id: 'in', label: 'Inside', time: 1, pinned: true, children: [] }],
      },
    ]);
    // Without a manifest: the components whose entries it shows are named
    const pages = [{ id: 'mine', label: 'Machines', entries: ['str-machines'] }];
    const draw = async (flat: boolean) => {
      const nav = Object.assign(document.createElement('str-app-nav') as StrAppNav, {
        flat,
        pages,
      });
      document.body.append(nav);
      await nav.updateComplete;
      const texts = [...(nav.shadowRoot?.querySelectorAll('.entry, str-tree') ?? [])].map((e) =>
        e.localName === 'str-tree'
          ? (e as StrTree).items[0]?.label
          : ['.title', '.side span'].map((part) => e.querySelector(part)?.textContent).join(' ')
      );
      return { nav, texts };
    };
    const { texts } = await draw(false);
    expect(texts.map((text) => text?.split(' ')[0])).toEqual([
      'Old',
      'Inside',
      'New',
      'Old',
      'Group',
    ]);
    expect(texts[1]).toBe('Inside Group');
    const { nav: flat, texts: flatTexts } = await draw(true);
    expect(flatTexts.map((text) => text?.split(' ')[0])).toEqual(['Old', 'Inside', 'New', 'Group']);
    expect(flat.shadowRoot?.querySelector('h2')?.textContent).toBe('Machines');
    expect(flat.shadowRoot?.querySelector('.line')).toBeNull();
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
    nav.setPinned([navKey('wiki')]);
    await nav.updateComplete;
    // A pinned page keeps its sections
    expect(trees()[0]?.items).toMatchObject([
      { label: 'Wiki', children: [{ label: 'Beers' }, { label: 'Maps' }] },
    ]);
    nav.setPinned([key]);
    await nav.updateComplete;
    const folded = heard('str-menu-fold');
    trees()[1]?.dispatchEvent(
      new CustomEvent('str-fold', { detail: { id: navKey('wiki'), folded: false } })
    );
    expect(folded).toHaveBeenCalledWith({ folded: { [navKey('wiki')]: false } });
    nav._query = 'ven';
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

  it('gives what is open as values', async () => {
    const { nav, heard } = await show({ pages: [gigs] });
    nav.pages = menuProperties({ manifests: [{ src: '30078:a:gigs' }] }).pages as NavPage[];
    const selected = heard('str-menu-select');
    nav._open({ page: '30078:a:gigs', section: 'next' });
    expect(selected).toHaveBeenLastCalledWith({
      chat: '',
      manifest: '30078:a:gigs',
      section: 'next',
      space: '',
      post: '',
    });
    nav._open({ page: 'chats', item: 'marmot:ab' });
    expect(selected).toHaveBeenLastCalledWith({
      chat: 'marmot:ab',
      manifest: '',
      section: '',
      space: '',
      post: '',
    });
  });

  it('finds what isn’t in it with New: a manifest opens, a person starts in the component', async () => {
    const { nav, heard } = await show({ pages: [] });
    expect(nav.shadowRoot?.querySelector('str-search-box')).toBeNull();
    const beer = { id: '30078:b:beer', label: 'Beer' };
    const eva = { id: 'eva', label: 'Eva' };
    const started = vi.fn();
    customElements.define(
      'x-new-chat',
      class extends HTMLElement {
        show = started;
      }
    );
    const none = { set: () => {}, entries: () => [], subscribe: () => () => {} };
    stops.push(
      registerMenuSearch({ id: MANIFEST_SEARCH, label: 'Manifests', search: async () => [beer] }),
      registerMenuEntries({
        id: 'x-chats',
        header: 'x-new-chat',
        source: () => ({
          ...none,
          starts: () => 'Group',
          search: () => ({ id: 'people', label: 'People', search: async () => [eva] }),
        }),
      })
    );
    nav.pages = [{ id: 'chats', label: 'Chats', entries: ['x-chats'] }];
    await nav.updateComplete;
    const box = nav.shadowRoot?.querySelector('str-search-box');
    expect(box?.searches.map(({ label }) => label)).toEqual(['People', 'Manifests']);
    const selected = heard('str-menu-select');
    box?._pick({ search: MANIFEST_SEARCH, result: beer });
    expect(selected).toHaveBeenLastCalledWith({
      chat: '',
      manifest: beer.id,
      section: '',
      space: '',
      post: '',
    });
    box?._pick({ search: 'people', result: eva });
    expect(started).toHaveBeenCalledWith(eva);
    // One button for all of it: the component's own is gone
    expect(nav.shadowRoot?.querySelector('x-new-chat')).toMatchObject({ noButton: true });
    nav.shadowRoot?.querySelector<HTMLElement>('str-dialog-button button')?.click();
    expect(started).toHaveBeenLastCalledWith();
    expect(selected).toHaveBeenCalledOnce();
  });

  it('lists a found manifest while it is open', () => {
    const pages = (input: Record<string, unknown>) =>
      (menuProperties(input).pages as NavPage[]).map(({ id }) => id);
    expect(pages({})).toEqual(['chats']);
    expect(pages({ chats: false, manifests: [{ src: 'a' }], manifest: 'a' })).toEqual(['a']);
    const found = `30078:${'a'.repeat(64)}:stufftr:beer`;
    const listed = { chats: false, manifests: [{ src: 'a' }] };
    expect(pages({ ...listed, manifest: found })).toEqual(['a', found]);
    expect(menuProperties({ create: ['dm', 'channel'] }).entryProps).toEqual({
      'str-chat-list': { create: 'dm,channel' },
    });
    // One a link brought, which has no address: nothing the reader could add
    expect(pages({ ...listed, manifest: 'link' })).toEqual(['a']);
    expect(menuProperties({ chat: 'marmot:ab' }).selected).toEqual({
      page: 'chats',
      item: 'marmot:ab',
    });
  });
});

describe('a page known only later (#1034)', () => {
  it('gets its name once its manifest is, and a changed one', async () => {
    const src = `30078:${'a'.repeat(64)}:stufftr:own-draft`;
    vi.stubGlobal('WebSocket', undefined);
    stops.push(() => vi.unstubAllGlobals());
    const nav = Object.assign(document.createElement('str-app-nav') as StrAppNav, {
      pages: [{ id: src, src }],
      relays: [],
    });
    document.body.append(nav);
    await nav.updateComplete;
    const name = () => nav._menus.get(src)?.name;
    expect(name()).toBeUndefined();
    const { registerManifestAt } = await import('@stufftr/manifest/lookup');
    const own = page('My draft', { list: 'List' }).manifest as object;
    stops.push(registerManifestAt(src, own));
    await expect.poll(name).toBe('My draft');
    stops.push(registerManifestAt(src, { ...own, metadata: { name: 'Renamed' } }));
    await expect.poll(name).toBe('Renamed');
  });
});
