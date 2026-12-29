import type { NostrPostManifest } from '@stufftr/manifest/types';
import { registerKindReader } from '@stufftr/plugins/kindReaders';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { otherVersions } from './otherVersions';

const version = (pubkey: string, created_at: number, content: string): SignedEvent => ({
  id: `${pubkey}${created_at}`,
  kind: 30818,
  pubkey,
  created_at,
  tags: [['d', 'jam']],
  content,
  sig: '',
});
const post = { id: 'page', version: '1', fields: [] } as NostrPostManifest;

describe('otherVersions (#509)', () => {
  it('reads other authors’ versions of the page being edited, newest first', async () => {
    const own = version('a', 5, 'own');
    const off = registerKindReader({
      id: 'test',
      kinds: [30818],
      versions: async () => [
        version('b', 1, 'old'),
        own,
        version('a', 1, 'older'),
        version('c', 3, 'new'),
      ],
      values: (event) => ({ body: event.content }),
    });
    expect(await otherVersions({ mode: 'edit', event: own }, post)).toEqual([
      { pubkey: 'c', values: { body: 'new' } },
      { pubkey: 'b', values: { body: 'old' } },
    ]);
    expect(await otherVersions({ mode: 'compose' }, post)).toEqual([]);
    off();
    expect(await otherVersions({ mode: 'edit', event: own }, post)).toEqual([]);
  });
});
