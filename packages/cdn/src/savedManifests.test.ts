// @vitest-environment happy-dom
/** Private lists of manifests: in the menu, in a feed's `from`, in Save (#943) */
import { memorySettings, memoryStore } from '@stufftr/local';
import { addSpace, fetchSpaceEvents, openOwnSpace } from '@stufftr/local/private';
import { fetchFeedEvents } from '@stufftr/posts';
import { type SignedEvent, setKnownPublicKey } from '@stufftr/signer';
import type { StrTree } from '@stufftr/ui/web/tree';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@stufftr/web/components';
import { getComponent } from '@stufftr/plugins/components';
import type { StrAppNav } from '@stufftr/web/app-nav';
import '@stufftr/web/app-nav';
import '@stufftr/list/components';
import { createList, fetchLists, itemFor, listPlaces, placeName } from '@stufftr/list';

const menuProperties = (input: Record<string, unknown>) =>
  getComponent('str-app-nav')?.properties?.(input, { id: 'menu' }) ?? {};
const me = 'a'.repeat(64);
const ann = 'b'.repeat(64);
const manifest = (id: string, name: string): SignedEvent => ({
  id: id.padStart(64, '0'),
  pubkey: ann,
  kind: 30078,
  created_at: 10,
  sig: 's',
  tags: [
    ['d', `stufftr:${id}`],
    ['l', 'dashboard', 'stufftr.type'],
  ],
  content: JSON.stringify({
    $schema: 'stufftr:manifest@0.1.0',
    id,
    version: '1.0.0',
    metadata: { name },
    body: [
      {
        format: 'json-render@0.24',
        spec: { root: 'it', elements: { it: { type: 'StrText', props: {}, children: [] } } },
      },
    ],
  }),
});
const published = [manifest('1', 'Gigs'), manifest('2', 'Our plans')];
const [gigs, plans] = ['1', '2'].map((id) => `30078:${ann}:stufftr:${id}`) as [string, string];
const relay = vi.hoisted(() => ({ signed: [] as unknown[], asked: [] as unknown[] }));
vi.mock('@stufftr/signer', async (original) => {
  const real = await original<typeof import('@stufftr/signer')>();
  return {
    ...real,
    getPublicKey: async () => 'a'.repeat(64),
    fetchUserRelays: async () => ['wss://r'],
    fetchEvents: async (given: object) => {
      const filters = [given].flat() as Parameters<typeof real.matchesFilter>[1][];
      relay.asked.push(...filters);
      const sources = await real.querySources?.(filters);
      return [...published, ...(sources ?? [])].filter((e) =>
        filters.some((filter) => real.matchesFilter(e, filter))
      );
    },
    signAndPublish: async (event: object) => {
      relay.signed.push(event);
      return {
        signedEvent: { ...event, id: 'f'.repeat(64), sig: 's' },
        publishResults: { success: 1 },
      };
    },
  };
});

const stops: (() => void)[] = [];
beforeEach(() => {
  setKnownPublicKey(me);
  stops.push(openOwnSpace(memorySettings()));
});
afterEach(() => {
  document.body.replaceChildren();
  for (const stop of stops.splice(0)) stop();
  setKnownPublicKey(undefined);
  relay.signed.splice(0);
  relay.asked.splice(0);
});
const show = (input: object): StrAppNav => {
  const nav = document.createElement('str-app-nav') as StrAppNav;
  document.body.append(Object.assign(nav, menuProperties({ chats: false, ...input })));
  return nav;
};
const items = (nav: StrAppNav) =>
  [...(nav.shadowRoot?.querySelectorAll<StrTree>('str-tree') ?? [])]
    .flatMap((tree) => tree.items)
    .map(({ label, note, actions }) => [label, note, actions?.[actions.length - 1]?.label]);
const act = (nav: StrAppNav, action: string) =>
  nav.shadowRoot
    ?.querySelector('str-tree')
    ?.dispatchEvent(
      new CustomEvent('str-tree-action', { detail: { id: JSON.stringify([gigs]), action } })
    );
/** A list a member shares in a group's space */
async function club() {
  const store = memoryStore();
  await store.publish({
    ...manifest('9', ''),
    kind: 30003,
    content: '',
    tags: [['d', 'stufftr:in-club:manifests'], ['title', 'Ours'], ['a', plans], ['-']],
  });
  stops.push(addSpace({ id: 'club', name: 'Club', store }));
}

it('saves the open one to a private list, without the signer, and removes it', async () => {
  const nav = show({ manifest: gigs });
  await expect.poll(() => items(nav)).toEqual([['Gigs', undefined, 'Save for me']]);
  act(nav, 'str-save');
  await expect.poll(() => items(nav)).toEqual([['Gigs', undefined, 'Remove']]);
  const [list] = await fetchSpaceEvents({ kinds: [30003] }, ['private']);
  expect(list).toMatchObject({ pubkey: me, sig: '' });
  expect(list?.tags).toContainEqual(['a', gigs]);
  expect(relay.signed).toEqual([]);
  // Relays never hear of the private list
  expect(JSON.stringify(relay.asked)).not.toContain('stufftr:private');
  Object.assign(nav, menuProperties({ chats: false }));
  await expect.poll(() => items(nav)).toEqual([['Gigs', undefined, 'Remove']]);
  act(nav, 'str-remove');
  await expect.poll(() => items(nav)).toEqual([]);
});

it('keeps the one found in the menu when it is closed, so it can still be saved', async () => {
  const nav = show({ manifest: gigs });
  await expect.poll(() => items(nav)).toHaveLength(1);
  Object.assign(nav, menuProperties({ chats: false }));
  await expect.poll(() => items(nav)).toEqual([['Gigs', undefined, 'Save for me']]);
});

it("shows a group's list with the group's name, and nothing with saved: false", async () => {
  await club();
  const nav = show({});
  await expect.poll(() => items(nav)).toEqual([['Our plans', 'Club', 'Save for me']]);
  document.body.replaceChildren();
  const listed = show({ saved: false, manifests: [{ src: gigs, label: 'Mine' }] });
  await expect.poll(() => items(listed)).toEqual([['Mine', undefined, 'Pin']]);
});

it('a list shows what private and shared lists name', async () => {
  await club();
  const [own] = listPlaces();
  await createList({ title: 'Later', items: [itemFor(gigs)], ...(own ? { space: own } : {}) });
  const read = async (from: ('private' | 'community')[]) =>
    (await fetchFeedEvents({ kinds: [30078] }, { from, onUpdate: () => {} })).events
      .map((e) => e.id.slice(-1))
      .sort();
  expect(await read(['private'])).toEqual(['1']);
  expect(await read(['community'])).toEqual(['2']);
  expect(await read(['private', 'community'])).toEqual(['1', '2']);
});

it('lists of one name in two places are two lists, each with its place', async () => {
  const [own] = listPlaces();
  if (!own) throw new Error('no own space');
  await createList({ title: 'Later', items: [itemFor(gigs)], space: own });
  await createList({ title: 'Later', items: [itemFor(plans)] });
  expect(relay.signed).toHaveLength(1);
  const [mine] = (await fetchLists(me)).filter((list) => list.title);
  expect(mine && [mine.dTag, placeName(mine), mine.items.length]).toEqual([
    'stufftr:private:later',
    'Only me',
    1,
  ]);
  // Without its space a private list is never published
  for (const stop of stops.splice(0)) stop();
  await expect(createList({ title: 'x', space: own })).resolves.toMatchObject({ success: false });
  expect(relay.signed).toHaveLength(1);
});
