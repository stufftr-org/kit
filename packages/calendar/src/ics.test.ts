import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import { eventsToIcs, icsDTag, icsToDrafts } from './ics';

const pubkey = 'a'.repeat(64);
const utc = (d: number, h: number) => String(Date.UTC(2026, 9, d, h) / 1000);

const allDay = {
  kind: 31922,
  pubkey,
  created_at: 1_760_000_000,
  content: 'Three days of punk; bring earplugs',
  tags: [
    ['d', 'fest'],
    ['title', 'Punk, Fest'],
    ['start', '2026-10-21'],
    ['end', '2026-10-24'],
    ['location', 'Old Town'],
    ['r', 'https://fest.example'],
  ],
};
const timed = {
  kind: 31923,
  pubkey,
  created_at: 1_760_000_000,
  content: '',
  tags: [
    ['d', 'gig'],
    ['title', 'Gig'],
    ['start', utc(21, 17)],
    ['end', utc(21, 19)],
    ['start_tzid', 'Europe/Prague'],
  ],
};

describe('eventsToIcs', () => {
  it('leaves role lines (links to pages) out of the description', () => {
    const naddr = encodeNaddr(`30818:${pubkey}:doom-(musician)`);
    const withRoles = { ...allDay, content: `Three days of punk\nPerformers: nostr:${naddr}` };
    const ics = eventsToIcs([withRoles], { name: 'My gigs' }).replace(/\r\n /g, '');
    expect(ics).toContain('DESCRIPTION:Three days of punk\r\n');
    expect(ics).not.toContain('naddr1');
  });

  it('writes all-day and timed events as RFC 5545 entries', () => {
    // Unfolded: long lines continue on lines starting with a space
    const ics = eventsToIcs([allDay, timed], { name: 'My gigs' }).replace(/\r\n /g, '');
    expect(ics).toContain('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n');
    expect(ics).toContain('X-WR-CALNAME:My gigs');
    expect(ics).toContain(`UID:31922:${pubkey}:fest`);
    // All-day ends are exclusive, as in NIP-52
    expect(ics).toContain('DTSTART;VALUE=DATE:20261021\r\nDTEND;VALUE=DATE:20261024');
    expect(ics).toContain('SUMMARY:Punk\\, Fest');
    expect(ics).toContain('DESCRIPTION:Three days of punk\\; bring earplugs');
    expect(ics).toContain('LOCATION:Old Town');
    expect(ics).toContain('URL:https://fest.example');
    expect(ics).toContain('DTSTART:20261021T170000Z\r\nDTEND:20261021T190000Z');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('says what changed since a subscriber read it last (#372)', () => {
    const address = `31923:${pubkey}:gig`;
    const answer = (status: string, created_at: number, a = address) => ({
      pubkey: 'b'.repeat(64),
      created_at,
      tags: [
        ['a', a],
        ['status', status],
      ],
    });
    const deletion = { kind: 5, pubkey, created_at: 1_760_000_300, tags: [['a', address]] };
    const at = (seconds: number) => `SEQUENCE:${1_760_000_000 - 1_577_836_800 + seconds}\r\n`;
    const plain = eventsToIcs([timed], { refreshHours: 6 });
    expect(plain).toContain('REFRESH-INTERVAL;VALUE=DURATION:PT6H\r\nX-PUBLISHED-TTL:PT6H\r\n');
    expect(plain).toContain(
      `DTSTAMP:20251009T085320Z\r\nLAST-MODIFIED:20251009T085320Z\r\n${at(0)}STATUS:CONFIRMED`
    );

    const rsvp = [answer('accepted', 1_760_000_100), answer('tentative', 1_760_000_200)];
    const mine = eventsToIcs([allDay, timed], { rsvp });
    expect(mine).toContain(`${at(200)}STATUS:TENTATIVE`);
    expect(mine).not.toContain('Fest');
    expect(eventsToIcs([timed], { rsvp: [answer('declined', 1)] })).not.toContain('VEVENT');

    expect(eventsToIcs([timed], { deletions: [deletion] })).toContain(`${at(300)}STATUS:CANCELLED`);
    // Published again after it, or deleted by somebody else
    const again = { ...timed, created_at: 1_760_000_400 };
    const others = [{ ...deletion, pubkey: 'c'.repeat(64) }];
    expect(eventsToIcs([again], { deletions: [deletion] })).toContain('STATUS:CONFIRMED');
    expect(eventsToIcs([timed], { deletions: others })).toContain('STATUS:CONFIRMED');
  });

  it('folds long lines at 75 octets', () => {
    const long = { ...allDay, content: 'x'.repeat(200) };
    const lines = eventsToIcs([long]).split('\r\n');
    expect(lines.every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    expect(lines.some((line) => line.startsWith(' x'))).toBe(true);
  });
});

describe('icsToDrafts', () => {
  const facebookLike = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:e123456789@facebook.com',
    'DTSTART;TZID=America/Bogota:20261031T210000',
    'DTEND;TZID=America/Bogota:20261101T020000',
    'SUMMARY:Halloween Metal Night',
    'LOCATION:Barnaby Jones\\, Medellín',
    'DESCRIPTION:Bands: Doom\\nTickets at the door',
    'URL:https://www.facebook.com/events/123456789/',
    'CLASS:PUBLIC',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:e2@facebook.com',
    'DTSTART;VALUE=DATE:20261224',
    'DTEND;VALUE=DATE:20261226',
    'SUMMARY:Family thing that is very long and gets fol',
    ' ded here',
    'CLASS:PRIVATE',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:No uid',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  it('reads timed and all-day entries as drafts with a stable d-tag', () => {
    const [gig, family, ...rest] = icsToDrafts(facebookLike, 'Europe/Prague');
    expect(rest).toEqual([]);
    expect(gig).toEqual({
      uid: 'e123456789@facebook.com',
      dTag: 'ics:e123456789@facebook.com',
      allDay: false,
      private: false,
      formData: {
        title: 'Halloween Metal Night',
        when: { start: '2026-10-31T21:00', end: '2026-11-01T02:00', tzid: 'America/Bogota' },
        place: 'Barnaby Jones, Medellín',
        description: 'Bands: Doom\nTickets at the door',
        source: 'https://www.facebook.com/events/123456789/',
      },
    });
    expect(family).toMatchObject({
      allDay: true,
      private: true,
      formData: {
        title: 'Family thing that is very long and gets folded here',
        when: { start: '2026-12-24', end: '2026-12-25' },
      },
    });
    expect(icsDTag(' e2@facebook.com ')).toBe('ics:e2@facebook.com');
  });

  it("says the entry's page once: as its source, not at the end of the description too (#746)", () => {
    const page = 'https://www.facebook.com/events/1/';
    const read = (description: string) =>
      icsToDrafts(
        eventsToIcs([
          {
            ...allDay,
            content: description,
            tags: [...allDay.tags.filter(([n]) => n !== 'r'), ['r', page]],
          },
        ])
      )[0]?.formData.description;
    expect(read(`Doors at 8\n\n${page}`)).toBe('Doors at 8');
    expect(read(page)).toBeUndefined();
    expect(read('Tickets: https://tickets.example/1')).toBe('Tickets: https://tickets.example/1');
  });

  it("reads UTC times in the calendar's zone (X-WR-TIMEZONE), not the importer's", () => {
    const ics = eventsToIcs([timed]).replace(
      'VERSION:2.0',
      'VERSION:2.0\r\nX-WR-TIMEZONE:Europe/Berlin'
    );
    expect(icsToDrafts(ics, 'Asia/Bangkok')[0]?.formData.when).toEqual({
      start: '2026-10-21T19:00',
      end: '2026-10-21T21:00',
      tzid: 'Europe/Berlin',
    });
  });

  it('reads UTC times in the viewer zone, and round-trips its own export', () => {
    const [back] = icsToDrafts(eventsToIcs([timed]), 'Europe/Prague');
    expect(back?.formData.when).toEqual({
      start: '2026-10-21T19:00',
      end: '2026-10-21T21:00',
      tzid: 'Europe/Prague',
    });
    const [fest] = icsToDrafts(eventsToIcs([allDay]));
    expect(fest?.formData).toMatchObject({
      title: 'Punk, Fest',
      when: { start: '2026-10-21', end: '2026-10-23' },
      place: 'Old Town',
      source: 'https://fest.example',
    });
  });
});
