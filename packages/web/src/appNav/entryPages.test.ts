// @vitest-environment happy-dom
import { registerManifestAt } from '@stufftr/manifest/lookup';
import { type MenuEntry, type MenuManifest, registerMenuEntries } from '@stufftr/plugins/menu';
import type { StrTree } from '@stufftr/ui/web/tree';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { type NavPage, navKey, type StrAppNav } from './appNav';
import { menuProperties } from './manifest';
import './appNav';

beforeAll(() => import('./pages'));

const stops: Array<() => void> = [];
afterEach(() => {
  document.body.replaceChildren();
  for (const stop of stops.splice(0)) stop();
  vi.unstubAllGlobals();
});

const src = `30078:${'a'.repeat(64)}:stufftr:zine`;
const ZINE: MenuManifest = { entry: 'zine', src, space: 'space-1' };

/** A page with two sections; `places`: the second one places the component */
const manifest = (places = false) => ({
  id: 'zine',
  version: '1.0.0',
  metadata: { name: 'The zine' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrStack', props: {}, children: ['gigs', 'talk'] },
          gigs: { type: 'StrSection', props: { label: 'Gigs' }, children: [] },
          talk: {
            type: 'StrSection',
            props: { label: 'Talk' },
            children: places ? ['own'] : [],
          },
          own: { type: 'StrThings', props: {}, children: [] },
        },
      },
    },
  ],
});

const ENTRIES: MenuEntry[] = [
  { id: 'zine', label: 'Prague zine', count: 2, pinned: false },
  { id: 'bob', label: 'Bob' },
];

/** A pretend component whose first entry has a page */
async function show(set: Partial<StrAppNav> = {}) {
  vi.stubGlobal('WebSocket', undefined);
  const listeners = new Set<() => void>();
  const act = vi.fn((_id: string, _action: string) => false);
  let pages: MenuManifest[] = [];
  stops.push(
    registerMenuEntries({
      id: 'str-things',
      header: 'test-new-thing',
      panel: 'test-thing-panel',
      source: () => ({
        set: () => {},
        act,
        entries: () => ENTRIES,
        manifests: () => pages,
        subscribe: (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      }),
    })
  );
  const nav = Object.assign(document.createElement('str-app-nav') as StrAppNav, {
    pages: [{ id: 'chats', label: 'Chats', entries: ['str-things'] }] satisfies NavPage[],
    relays: [],
    ...set,
  });
  document.body.append(nav);
  await nav.updateComplete;
  const root = () => nav.shadowRoot as ShadowRoot;
  /** Lines and rows as they stand, top to bottom */
  const shown = () =>
    [...root().querySelectorAll('.name .label, .entry .title, str-tree')].flatMap((found) =>
      found.localName === 'str-tree'
        ? (found as StrTree).items.map(({ label }) => label)
        : [found.textContent?.trim()]
    );
  const heard = (name: string) => {
    const listener = vi.fn();
    nav.addEventListener(name, (e) => listener((e as CustomEvent).detail));
    return listener;
  };
  const setPages = async (next: MenuManifest[]) => {
    pages = next;
    for (const listener of listeners) listener();
    await nav.updateComplete;
  };
  return { nav, root, shown, heard, setPages, act };
}

describe("an entry's page in <str-app-nav> (#868)", () => {
  it('shows the entry once, after the sections of its page; before it is read, where it was', async () => {
    const { shown, setPages, root } = await show();
    await setPages([ZINE]);
    expect(shown()).toEqual(['Chats', 'Prague zine', 'Bob']);
    stops.push(registerManifestAt(src, manifest()));
    await expect
      .poll(shown)
      .toEqual(['Chats', 'Bob', 'Prague zine', 'Gigs', 'Talk', 'Prague zine']);
    // "New" is the chats' own, not each group's
    expect(root().querySelectorAll('test-new-thing')).toHaveLength(1);
    await setPages([]);
    expect(shown()).toEqual(['Chats', 'Prague zine', 'Bob']);
  });

  it('shows it where the page places the component', async () => {
    stops.push(registerManifestAt(src, manifest(true)));
    const { shown, setPages } = await show();
    await setPages([ZINE]);
    await expect
      .poll(shown)
      .toEqual(['Chats', 'Bob', 'Prague zine', 'Gigs', 'Talk', 'Prague zine']);
  });

  it('opens the page with its address and space, or the entry; both are marked', async () => {
    stops.push(registerManifestAt(src, manifest()));
    const { nav, root, shown, setPages, heard } = await show();
    await setPages([ZINE]);
    await expect.poll(() => shown().length).toBe(6);
    const [opened, selected] = [heard('str-menu-open'), heard('str-menu-select')];
    const tree = () => root().querySelector('str-tree') as StrTree;
    const id = navKey('entry:zine', 'gigs');
    tree().dispatchEvent(new CustomEvent('str-select', { detail: { selected: id } }));
    const target = { page: 'entry:zine', src, space: 'space-1' };
    expect(opened).toHaveBeenLastCalledWith({ ...target, section: 'gigs' });
    const page = { chat: '', manifest: src, section: 'gigs', space: 'space-1', post: '' };
    expect(selected).toHaveBeenLastCalledWith(page);
    // An app names what is open by its address, as in a manifest
    // It isn't one the reader found, which would stay in the menu
    expect(menuProperties(page).pages).toHaveLength(1);
    nav.selected = menuProperties(page).selected as StrAppNav['selected'];
    await nav.updateComplete;
    expect(tree().selected).toBe(id);

    const row = () => [...root().querySelectorAll<HTMLElement>('.entry button')].pop();
    row()?.click();
    expect(opened).toHaveBeenLastCalledWith({ ...target, item: 'zine' });
    const chat = { chat: 'zine', manifest: '', section: '', space: '', post: '' };
    expect(selected).toHaveBeenLastCalledWith(chat);
    nav.selected = menuProperties(chat).selected as StrAppNav['selected'];
    await nav.updateComplete;
    expect(row()?.getAttribute('aria-current')).toBe('true');
  });

  it("stands for the same page of the app's, and in a flat menu the entry stays", async () => {
    stops.push(registerManifestAt(src, manifest()));
    const chats = { id: 'chats', label: 'Chats', entries: ['str-things'] };
    const { nav, shown, setPages } = await show({ pages: [chats, { id: 'own', src }] });
    await expect.poll(shown).toContain('The zine');
    await setPages([ZINE]);
    await expect.poll(shown).not.toContain('The zine');
    nav.flat = true;
    await nav.updateComplete;
    expect(shown()).toEqual(['Prague zine', 'Bob']);
  });
});
