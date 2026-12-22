import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { deletionFilters, withoutDeleted } from './deletions';

const ALICE = 'a'.repeat(64);
const BOB = 'b'.repeat(64);
const event = (id: string, pubkey: string, kind = 1, tags: string[][] = [], created_at = 10) =>
  ({ id, pubkey, kind, tags, created_at, content: '', sig: '' }) as SignedEvent;

describe('deletion requests in a store that keeps them (NIP-09, Q40.4 on #560)', () => {
  it('leaves out what its own author deleted, by id or by address up to the request', () => {
    const note = event('n1', ALICE);
    const page = event('p1', ALICE, 30023, [['d', 'gig']], 10);
    const later = event('p2', ALICE, 30023, [['d', 'gig']], 30);
    const deletions = [
      event('x1', ALICE, 5, [['e', 'n1']]),
      event('x2', ALICE, 5, [['a', `30023:${ALICE}:gig`]], 20),
    ];
    expect(withoutDeleted([note, page, later], deletions)).toEqual([later]);
  });

  it("ignores someone else's request", () => {
    const note = event('n1', ALICE);
    const page = event('p1', ALICE, 30023, [['d', 'gig']]);
    const theirs = [
      event('x1', BOB, 5, [['e', 'n1']]),
      event('x2', BOB, 5, [['a', `30023:${ALICE}:gig`]], 20),
    ];
    expect(withoutDeleted([note, page], theirs)).toEqual([note, page]);
  });

  it('finds the requests by id and by address', () => {
    const page = event('p1', ALICE, 30023, [['d', 'gig']]);
    expect(deletionFilters([event('n1', ALICE), page])).toEqual([
      { kinds: [5], '#e': ['n1', 'p1'] },
      { kinds: [5], '#a': [`30023:${ALICE}:gig`] },
    ]);
    expect(deletionFilters([])).toEqual([]);
  });
});
