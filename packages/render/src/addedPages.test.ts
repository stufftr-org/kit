/** The manifests a reader adds to a menu, without any UI (#943) */
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { expect, it } from 'vitest';
import { withAdded, withAddedPages } from './addedPages';

const [gigs, plans] = ['gigs', 'plans'].map((id) => `30078:${'b'.repeat(64)}:stufftr:${id}`) as [
  string,
  string,
];
const labels = { add: 'Add', remove: 'Remove' };

it('knows an address and its naddr as the same manifest', () => {
  const naddr = encodeNaddr(gigs) ?? '';
  expect(withAdded([naddr, plans], gigs, true)).toEqual([plans, gigs]);
  expect(withAdded([naddr, plans], gigs, false)).toEqual([plans]);
});

it("lists the app's own, then the added ones, then those found", () => {
  const own = { id: 'home', src: gigs };
  const found = { id: 'x', src: plans, isFound: true };
  expect(withAddedPages([own], [gigs], [found], labels)).toEqual([
    own,
    { ...found, actions: [{ id: 'str-add', label: 'Add' }] },
  ]);
  expect(withAddedPages([own], [plans], [found], labels)).toEqual([
    own,
    { id: plans, src: plans, icon: '📄', actions: [{ id: 'str-remove', label: 'Remove' }] },
  ]);
});
