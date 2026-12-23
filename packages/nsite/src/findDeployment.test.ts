import { fetchEvents, sha256Hex } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findDeployment } from './deploy';
import { aggregateHash, snapshotUrl } from './site';

vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

describe('findDeployment (review 6471350205)', () => {
  it('asks only known public https servers the snapshot names', async () => {
    const sha256 = await sha256Hex(new TextEncoder().encode('a'));
    const paths = [{ path: '/index.html', sha256 }];
    const x = await aggregateHash(paths);
    const snapshot = (id: string, servers: string[]) => ({
      id,
      kind: 5128,
      pubkey: 'e'.repeat(64),
      created_at: 1,
      content: '',
      sig: 's',
      tags: [['path', '/index.html', sha256], ['x', x], ...servers.map((s) => ['server', s])],
    });
    vi.mocked(fetchEvents).mockResolvedValue([
      // Probes this device, or answers for files from a server its author runs
      snapshot('1'.repeat(64), [
        'http://127.0.0.1:8080',
        'https://192.168.1.2',
        'https://own.evil',
      ]),
      snapshot('2'.repeat(64), ['https://Known.example/']),
    ] as never);
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      return new Response(null, { status: 200 });
    });
    const url = await findDeployment(x, { servers: ['https://known.example'] });
    expect(url).toBe(snapshotUrl('2'.repeat(64)));
    expect(asked).toEqual([`https://known.example/${sha256}`]);
  });
});
