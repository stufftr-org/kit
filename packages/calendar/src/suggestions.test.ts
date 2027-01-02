import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { type BookmarkList, parseList } from '@stufftr/list';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { suggestedIn, suggestionAnswer, suggestionComment, suggestionsFor } from './suggestions';

const ANA = 'a'.repeat(64);
const BOB = 'b'.repeat(64);
const EVA = 'e'.repeat(64);
const GIG = `31923:${BOB}:gig-0305`;
const OTHER = `31922:${BOB}:fest`;
const PUNK = `31924:${ANA}:punk-in-prague`;

const calendar = (addresses: string[] = []) =>
  parseList({
    id: 'c'.repeat(64),
    kind: 31924,
    pubkey: ANA,
    created_at: 1,
    content: '',
    tags: [['d', 'punk-in-prague'], ['title', 'Punk'], ...addresses.map((a) => ['a', a])],
  }) as BookmarkList;

let count = 0;
const signed = (event: Partial<SignedEvent>): SignedEvent => {
  count += 1;
  const id = count.toString(16).padStart(64, '0');
  const empty = { kind: 1111, pubkey: EVA, created_at: count, content: '', tags: [], sig: '' };
  // In the order they are made, not all of the same second
  return { ...empty, id, ...event, created_at: count } as SignedEvent;
};
const comment = (address: string, note?: string, pubkey = EVA) =>
  signed(suggestionComment(calendar(), address, pubkey, { note }) as Partial<SignedEvent>);

describe('events suggested for a calendar (ADR-0035)', () => {
  it('are a comment on it, as in the ADR', () => {
    const relays = ['wss://relay.example'];
    const note = 'They played here in May, it was great.';
    const { kind, content, tags } = suggestionComment(calendar(), GIG, EVA, { note, relays });
    expect(kind).toBe(1111);
    expect(content).toBe(`add:events:nostr:${encodeNaddr(GIG, relays)}\n${note}`);
    expect(tags).toEqual(
      expect.arrayContaining([
        ['A', PUNK],
        ['K', '31924'],
        ['P', ANA],
        ['a', PUNK],
        ['k', '31924'],
        ['p', ANA],
        ['q', GIG, 'wss://relay.example', BOB],
      ])
    );
  });

  it('are read from the lines, the rest is the note', () => {
    const line = (address: string) => `add:events:nostr:${encodeNaddr(address)}`;
    expect(suggestedIn(`Both!\n${line(GIG)}\nADD : events : ${encodeNaddr(OTHER)}`)).toEqual({
      addresses: [GIG, OTHER],
      note: 'Both!',
    });
    // Another field, something that is no calendar event, and talk about one
    const others = [`add:people:nostr:${encodeNaddr(GIG)}`, line(PUNK), `See ${encodeNaddr(GIG)}`];
    expect(suggestedIn(others.join('\n')).addresses).toEqual([]);
  });

  it('come once each, without those in the calendar; a request is the event itself', () => {
    const [first, second] = [comment(GIG, 'Yes'), comment(GIG, undefined, BOB)];
    const request = signed({
      kind: 31922,
      pubkey: BOB,
      content: 'A fest',
      tags: [
        ['d', 'fest'],
        ['a', PUNK],
      ],
    });
    const elsewhere = signed({ ...comment(OTHER), tags: [['A', `31924:${BOB}:x`]] });
    const events = [second, request, first, elsewhere];
    expect(suggestionsFor(calendar(), events)).toEqual([
      {
        address: GIG,
        from: [
          { event: first, note: 'Yes' },
          { event: second, note: '' },
        ],
      },
      { address: OTHER, from: [{ event: request, note: '' }] },
    ]);
    expect(suggestionsFor(calendar([GIG]), events).map((s) => s.address)).toEqual([OTHER]);
  });

  it('are declined by the owner’s 👎 or answer, nobody else’s', () => {
    const suggested = comment(GIG);
    const tags = [['e', suggested.id]] as SignedEvent['tags'];
    const reaction = (pubkey: string, content: string) =>
      signed({ kind: 7, pubkey, content, tags });
    const declined = (...answers: SignedEvent[]) =>
      suggestionsFor(calendar(), [suggested], answers)[0]?.declined;
    expect(declined(reaction(EVA, '👎'), reaction(ANA, '❤️'))).toBeUndefined();
    expect(declined(reaction(ANA, '👎'))).toEqual({});
    const answer = suggestionAnswer(calendar(), suggested, ' Not punk ');
    expect(answer.tags).toEqual(expect.arrayContaining([['e', suggested.id, '', EVA]]));
    expect(declined(signed(answer as Partial<SignedEvent>))).toEqual({ text: 'Not punk' });
  });
});
