import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { describe, expect, it, vi } from 'vitest';
import { type AgendaQuery, agendaFilters, isInAgenda, resolveAgenda } from './agendaQuery';

const ME = 'b'.repeat(64);
const FRIEND = 'c'.repeat(64);
const CALENDAR = `31924:${ME}:prague`;
const window = { from: '2026-10-21', days: 1, tzid: 'UTC' };

const stored: Partial<SignedEvent>[] = [
  {
    kind: 31924,
    pubkey: ME,
    tags: [
      ['d', 'prague'],
      ['a', `31922:${ME}:fest`],
      ['a', `31923:${FRIEND}:talk`],
      ['a', `30818:${FRIEND}:some-page`],
    ],
  },
  ...(
    [
      [ME, 'gig', 'accepted', 1],
      [ME, 'fest', 'tentative', 1],
      [ME, 'late', 'accepted', 1],
      [ME, 'late', 'declined', 2],
      [FRIEND, 'late', 'accepted', 1],
    ] as const
  ).map(([pubkey, d, status, created_at]) => ({
    kind: 31925,
    pubkey,
    created_at,
    tags: [
      ['a', `31923:${ME}:${d}`],
      ['status', status],
    ] as SignedEvent['tags'],
  })),
];
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  resolveLists: async () => stored[0]?.tags?.flatMap((t) => (t[0] === 'a' ? [t[1]] : [])),
  fetchEvents: async (filter: FetchFilter) =>
    stored.filter(
      (e) => filter.kinds?.includes(e.kind ?? 0) && filter.authors?.includes(e.pubkey ?? '')
    ),
}));

const ask = async (query: AgendaQuery) => agendaFilters(await resolveAgenda(query), window);

describe('agendaFilters', () => {
  it("asks for calendar events with the window's day tags", async () => {
    const days = { kinds: [31922, 31923], limit: 500, '#D': ['20747'] };
    expect(await ask({})).toEqual([days]);
    expect(await ask({ filters: [{ '#t': 'punk', '#g': ['u09t'] }, { authors: [ME] }] })).toEqual([
      { ...days, '#t': ['punk'], '#g': ['u09t'] },
      { ...days, authors: [ME] },
    ]);
    expect(await ask({ filters: [{ authors: [] }] })).toEqual([]);
  });

  it("asks a calendar's events by address, whatever their tags", async () => {
    const calendar = { addresses: { $list: CALENDAR } };
    const [fest, talk, page, topic] = await ask({ filters: [calendar, { '#t': ['punk'] }] });
    expect(fest).toEqual({ kinds: [31922], authors: [ME], '#d': ['fest'], limit: 500 });
    expect(talk).toEqual({ kinds: [31923], authors: [FRIEND], '#d': ['talk'], limit: 500 });
    expect(page?.kinds).toEqual([30818]);
    expect(topic).toMatchObject({ '#t': ['punk'], '#D': ['20747'] });
    // What isn't a calendar event isn't the agenda's
    const agenda = await resolveAgenda({ filters: [calendar] });
    const event = (kind: number, d: string) => ({
      kind,
      pubkey: FRIEND,
      created_at: 1,
      tags: [['d', d]],
    });
    expect(isInAgenda(event(31923, 'talk'), agenda)).toBe(true);
    expect(isInAgenda(event(30818, 'some-page'), agenda)).toBe(false);
  });

  it('lists what people are going to: each one’s newest answer', async () => {
    // Nobody signed in: `3::`, from a page's template
    expect(await ask({ filters: [{ rsvp: { authors: { $list: '3::' } } }] })).toEqual([]);
    const answered = async (rsvp: object) =>
      (await ask({ filters: [{ rsvp }] })).flatMap((filter) => filter['#d']);
    expect(await answered({ authors: ME })).toEqual(['gig', 'fest']);
    expect(await answered({ authors: ME, status: ['accepted'] })).toEqual(['gig']);
    expect(await answered({ authors: [ME, FRIEND], status: 'accepted' })).toEqual(['gig', 'late']);
    expect(await answered({ authors: undefined })).toEqual([]);
  });
});
