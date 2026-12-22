import type { NostrTag } from '@stufftr/core/nostr/event';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { deletionRequest } from './deletePost';

const me = 'a'.repeat(64);
const event = (kind: number, tags: NostrTag[] = []): SignedEvent => ({
  id: '1'.padStart(64, '0'),
  pubkey: me,
  sig: 's',
  kind,
  created_at: 10,
  content: '',
  tags,
});

describe('deleting a post (NIP-09, Q40.4 on #560)', () => {
  it('names a note by id and kind', async () => {
    const request = await deletionRequest(event(1), 20);
    expect(request).toMatchObject({ kind: 5, pubkey: me, created_at: 20, content: '' });
    expect(request.tags).toEqual(
      expect.arrayContaining([
        ['e', event(1).id],
        ['k', '1'],
      ])
    );
    expect(request.tags.some((tag) => tag[0] === 'a')).toBe(false);
  });

  it('names an addressable post by its address too', async () => {
    const request = await deletionRequest(event(30078, [['d', 'stufftr:gigs']]), 20);
    expect(request.tags).toEqual(
      expect.arrayContaining([
        ['a', `30078:${me}:stufftr:gigs`],
        ['k', '30078'],
      ])
    );
  });
});
