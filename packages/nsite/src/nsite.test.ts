import { sha256Hex } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deploySite } from './deploy';
import {
  aggregateHash,
  isSiteName,
  siteTemplate,
  siteUrl,
  snapshotTemplate,
  snapshotUrl,
} from './site';

const sha = (text: string) => sha256Hex(new TextEncoder().encode(text));
const PUBKEY = '5cb8926e9443580638187403cf6e0696cb23be84f670040e1d46f4b52b3cf90c';

afterEach(() => vi.unstubAllGlobals());

describe('site events', () => {
  it('hashes the files in any order, as NIP-5A says', async () => {
    const a = { path: '/index.html', sha256: 'b'.repeat(64) };
    const b = { path: '/a.ico', sha256: 'a'.repeat(64) };
    const expected = await sha(`${b.sha256} /a.ico\n${a.sha256} /index.html\n`);
    expect(await aggregateHash([a, b])).toBe(expected);
    expect(await aggregateHash([b, a])).toBe(expected);
  });

  it('makes the gateway addresses', () => {
    expect(siteUrl(PUBKEY, 'gigs')).toBe(
      'https://2b70n74ii1k0s96wxeqeihmf4c9wil2oueizx0du0hlfk2vwnggigs.nsite.lol/'
    );
    expect(snapshotUrl(`${'0'.repeat(63)}1`)).toBe(`https://v${'0'.repeat(49)}1.nsite.lol/`);
  });

  it('adds an alt tag (NIP-31) with the title, else the name', () => {
    const alt = (tags: string[][]) => tags.find((t) => t[0] === 'alt')?.[1];
    expect(alt(siteTemplate('gigs', [], 'x').tags)).toBe('Website: gigs');
    expect(alt(snapshotTemplate(PUBKEY, 'gigs', [], 'x', { title: 'Gigs' }).tags)).toBe(
      'Website: Gigs'
    );
  });

  it('knows a site name', () => {
    expect(['a', 'my-page', 'abcdefghijklm'].every(isSiteName)).toBe(true);
    expect(['', 'a-', 'Ab', 'abcdefghijklmn', 'a b'].some(isSiteName)).toBe(false);
  });
});

describe('deploySite', () => {
  it('asks for one upload signature for all files and fails when no server takes them', async () => {
    const signed: Array<{ kind: number; tags: string[][] }> = [];
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
    const result = await deploySite(
      [
        { path: '/index.html', content: 'a', type: 'text/html' },
        { path: '/404.html', content: 'b', type: 'text/html' },
      ],
      {
        name: 'page',
        replace: true,
        servers: ['https://one.example'],
        signer: {
          pubkey: PUBKEY,
          sign: async (template) => {
            signed.push(template);
            return { ...template, pubkey: PUBKEY, id: 'i', sig: 's' };
          },
        },
      }
    );
    expect(result.success).toBe(false);
    expect(signed.map((e) => e.kind)).toEqual([24242]);
    expect(signed[0]?.tags.filter((t) => t[0] === 'x').map((t) => t[1])).toEqual([
      await sha('a'),
      await sha('b'),
    ]);
  });

  it('refuses a name no gateway can serve', async () => {
    expect((await deploySite([], { name: 'Not a name' })).success).toBe(false);
  });
});
