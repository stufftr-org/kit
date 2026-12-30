// @vitest-environment happy-dom
/** Private items on the reader's own lists (#326) */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchEvents, matchesFilter } from './fetch';
import type { SignedEvent } from './index';
import { setKnownPublicKey } from './knownPubkey';
import { resolveLists } from './nostrLists';

vi.mock('./fetch', async (original) => ({
  ...(await original<typeof import('./fetch')>()),
  DEFAULT_RELAYS: ['wss://default.example'],
  fetchEvents: vi.fn(),
}));
vi.mock('./relays', () => ({ fetchUserRelays: vi.fn(async () => []) }));

const ME = 'a'.repeat(64);
const OPEN = 'b'.repeat(64);
const HIDDEN = 'c'.repeat(64);
const SCENE = `30000:${ME}:scene`;
const decrypt = vi.fn(async (_from: string, text: string) => text.replace('sealed:', ''));
let versions = 0;
let list: SignedEvent;
const listWith = (content: string, kind = 30000): SignedEvent => ({
  id: `list${versions++}`,
  pubkey: ME,
  kind,
  created_at: 1,
  sig: '',
  content,
  tags: [
    ['d', 'scene'],
    ['p', OPEN],
  ],
});

beforeEach(() => {
  list = listWith(`sealed:${JSON.stringify([['p', HIDDEN], ['p', 'nobody'], 'junk'])}`);
  vi.mocked(fetchEvents).mockImplementation(async (filters) =>
    [filters].flat().some((filter) => matchesFilter(list, filter)) ? [list] : []
  );
  Object.assign(window, { nostr: { nip44: { decrypt } } });
});
afterEach(() => {
  setKnownPublicKey(undefined);
  decrypt.mockClear();
});

it("reads them on the reader's own list, opening each version once", async () => {
  setKnownPublicKey(ME);
  expect(await resolveLists(SCENE, 'p')).toEqual([OPEN, HIDDEN]);
  expect(await resolveLists(SCENE, 'p')).toEqual([OPEN, HIDDEN]);
  expect(decrypt).toHaveBeenCalledTimes(1);
  expect(decrypt).toHaveBeenCalledWith(ME, list.content);
});

it('asks no signer for a list of someone else, nor while nobody is known', async () => {
  expect(await resolveLists(SCENE, 'p')).toEqual([OPEN]);
  setKnownPublicKey(OPEN);
  expect(await resolveLists(SCENE, 'p')).toEqual([OPEN]);
  expect(decrypt).not.toHaveBeenCalled();
});

it('answers with the public ones first, and again when the reader signs in', async () => {
  const onChange = vi.fn();
  expect(await resolveLists(SCENE, 'p', { onChange })).toEqual([OPEN]);
  setKnownPublicKey(ME);
  await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith([OPEN, HIDDEN]));
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('keeps the public ones when the signer refuses, or the content is something else', async () => {
  setKnownPublicKey(ME);
  decrypt.mockRejectedValueOnce(new Error('no'));
  expect(await resolveLists(SCENE, 'p')).toEqual([OPEN]);
  list = listWith('old?iv=nip04');
  expect(await resolveLists(SCENE, 'p')).toEqual([OPEN]);
  list = listWith('{"wss://relay.example":{}}', 3);
  expect(await resolveLists(`3:${ME}:`, 'p')).toEqual([OPEN]);
  expect(decrypt).toHaveBeenCalledTimes(1);
});
