import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { fetchEvents, fetchUserRelays, publishEvent } from '@stufftr/signer';
import { afterEach, expect, it, vi } from 'vitest';
import { fetchTheme, publishTheme } from './themes';

vi.mock('@stufftr/signer', () => ({
  DEFAULT_RELAYS: ['wss://default.example'],
  fetchEvents: vi.fn(),
  fetchUserRelays: vi.fn(async (_pubkey: string, relays: string[]) => relays),
  getPublicKey: async () => 'a'.repeat(64),
  publishEvent: vi.fn(),
}));

const ANA = 'a'.repeat(64);
const ADDRESS = `36767:${ANA}:zine`;
const theme = { scheme: 'light' as const, seeds: { primary: '#c1121f', surface: '#f4efe4' } };

afterEach(() => vi.clearAllMocks());

it('publishes a theme, and reads its newest version by address or naddr (#714)', async () => {
  const signed: { created_at: number; tags: string[][] }[] = [];
  vi.mocked(publishEvent).mockImplementation(async (event) => {
    const done = { ...event, id: `${signed.length}`, sig: '' };
    signed.push(done as never);
    return done as never;
  });
  const naddr = await publishTheme(theme, { d: 'zine', title: 'Zine' });
  expect(naddr).toBe(encodeNaddr(ADDRESS));
  const newest = signed[0];
  if (!newest) throw new Error('Nothing published');
  expect(newest).toMatchObject({ kind: 36767, content: '' });
  const older = { ...newest, id: 'old', created_at: newest.created_at - 5, tags: [['d', 'zine']] };
  vi.mocked(fetchEvents).mockResolvedValue([older, newest] as never);

  expect(await fetchTheme(ADDRESS)).toEqual({ label: 'Zine', theme });
  expect(vi.mocked(fetchEvents).mock.calls[0]?.[0]).toEqual({
    kinds: [36767],
    authors: [ANA],
    '#d': ['zine'],
  });
  const hinted = encodeNaddr(ADDRESS, ['wss://hint.example']) ?? '';
  expect(await fetchTheme(hinted)).toEqual({ label: 'Zine', theme });
  expect(vi.mocked(fetchUserRelays).mock.calls[1]?.[1]).toContain('wss://hint.example');
});

it('asks nobody about an address of something else', async () => {
  expect(await fetchTheme(`30078:${ANA}:x`)).toBeUndefined();
  expect(await fetchTheme('https://example.com')).toBeUndefined();
  expect(fetchEvents).not.toHaveBeenCalled();
});
