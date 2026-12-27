// @vitest-environment happy-dom
/** The manifests a user saved, in the menu (#943) */
import { memorySettings, memoryStore } from '@stufftr/local';
import { addSpace, openOwnSpace, savedPost, savePost } from '@stufftr/local/private';
import { type SignedEvent, setKnownPublicKey } from '@stufftr/signer';
import type { StrTree } from '@stufftr/ui/web/tree';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { StrAppNav } from './appNav';
import { menuProperties } from './manifest';
import './appNav';

const ann = 'b'.repeat(64);
const manifest = (id: string, name: string, tags: SignedEvent['tags'] = []): SignedEvent => ({
  id: id.padStart(64, '0'),
  pubkey: ann,
  kind: 30078,
  created_at: 10,
  sig: 's',
  tags: [
    ['d', `stufftr:${id}`],
    ['L', 'stufftr.type'],
    ['l', 'dashboard', 'stufftr.type'],
    ...tags,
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
const gigs = manifest('1', 'Gigs');
const address = `30078:${ann}:stufftr:1`;
// The relay has the published one
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: async (filter: { '#d'?: string[] }) =>
    filter['#d']?.includes('stufftr:1') ? [gigs] : [],
}));

const stops: (() => void)[] = [];
beforeEach(() => {
  setKnownPublicKey('a'.repeat(64));
  stops.push(openOwnSpace(memorySettings()));
});
afterEach(() => {
  document.body.replaceChildren();
  for (const stop of stops.splice(0)) stop();
  setKnownPublicKey(undefined);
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
      new CustomEvent('str-tree-action', { detail: { id: JSON.stringify([address]), action } })
    );

it('offers to save the open one, shows it from then on, and removes it', async () => {
  const nav = show({ manifest: address });
  await expect.poll(() => items(nav)).toEqual([['Gigs', undefined, 'Save for me']]);
  act(nav, 'str-save');
  await expect.poll(() => items(nav)).toEqual([['Gigs', undefined, 'Remove']]);
  expect(await savedPost(gigs)).toEqual(gigs);
  Object.assign(nav, menuProperties({ chats: false }));
  await expect.poll(() => items(nav)).toEqual([['Gigs', undefined, 'Remove']]);
  act(nav, 'str-remove');
  await expect.poll(() => items(nav)).toEqual([]);
});

it('keeps the one found in the menu when it is closed, so it can still be saved', async () => {
  const nav = show({ manifest: address });
  await expect.poll(() => items(nav)).toHaveLength(1);
  Object.assign(nav, menuProperties({ chats: false }));
  await expect.poll(() => items(nav)).toEqual([['Gigs', undefined, 'Save for me']]);
});

it('shows what a group shares, named with it, and leaves all out with saved: false', async () => {
  const store = memoryStore();
  await store.publish(manifest('2', 'Our plans', [['-']]));
  stops.push(addSpace({ id: 'club', name: 'Club', store }));
  await savePost(gigs);
  const nav = show({});
  await expect
    .poll(() => items(nav))
    .toEqual([
      ['Gigs', undefined, 'Remove'],
      ['Our plans', 'Club', 'Save for me'],
    ]);
  document.body.replaceChildren();
  const listed = show({ saved: false, manifests: [{ src: address, label: 'Mine' }] });
  await expect.poll(() => items(listed)).toEqual([['Mine', undefined, 'Pin']]);
});
