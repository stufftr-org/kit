import { datePlugin } from '@stufftr/plugin-date';
import { registerField } from '@stufftr/plugins/fields';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { CALENDAR_EVENT_MANIFEST as post } from './calendarManifest';
import { eventDuplicates, eventFacts } from './duplicates';
import { eventDifferences } from './eventDifferences';
import type { IcsDraft } from './ics';
import {
  fileChanges,
  importDTag,
  importEntry,
  importStep,
  isPastDraft,
  valuesWithTaken,
} from './importEntries';

registerField(datePlugin);

const ME = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);

const draft = (formData: Record<string, unknown> = {}, more: Partial<IcsDraft> = {}): IcsDraft => ({
  uid: '1@fb',
  dTag: 'ics:1@fb',
  allDay: true,
  private: false,
  ...more,
  formData: { title: 'Gig A', when: { start: '2026-09-20' }, place: 'Subzero', ...formData },
});

const event = (tags: string[][], more: Partial<SignedEvent> = {}): SignedEvent => ({
  id: 'e',
  sig: '',
  kind: 31922,
  pubkey: ME,
  created_at: 1,
  content: '',
  ...more,
  tags: [
    ['d', 'ics:1@fb'],
    ['title', 'Gig A'],
    ['start', '2026-09-20'],
    ['location', 'Subzero'],
    ...tags,
  ] as SignedEvent['tags'],
});

const retitled = (title: string, more: Partial<SignedEvent> = {}) => {
  const base = event([], more);
  return { ...base, tags: base.tags.map((t) => (t[0] === 'title' ? ['title', title] : t)) };
};

const entryOf = (from: IcsDraft, own: object[], copy?: Record<string, unknown>) =>
  importEntry(post, from, {
    pubkey: ME,
    own: own as SignedEvent[],
    duplicates: [],
    ...(copy ? { copy } : {}),
  });

describe('eventDifferences', () => {
  it('says each field the values fill in and the event says differently, as text', () => {
    const found = eventDifferences(post, draft({ title: 'Gig B', description: 'New' }).formData, {
      ...event([['image', 'https://x.example/a.jpg']]),
    });
    expect(found).toEqual([
      { id: 'title', label: 'Title', theirs: 'Gig A', ours: 'Gig B' },
      { id: 'description', label: 'Description', theirs: '', ours: 'New' },
    ]);
  });

  it('takes the same moment in another zone, spaces and any link of the event as the same', () => {
    const values = {
      title: ' Gig  A ',
      when: { start: '2026-09-20T20:00', tzid: 'Europe/Prague' },
      source: 'https://www.x.example/1/',
    };
    const timed = {
      ...event([], { kind: 31923 }),
      tags: [
        ['title', 'Gig A'],
        ['start', String(Date.UTC(2026, 8, 20, 18) / 1000)],
        ['start_tzid', 'Europe/London'],
        ['r', 'https://x.example/1'],
      ],
    };
    expect(eventDifferences(post, values, timed)).toEqual([]);
  });
});

describe('importEntry', () => {
  it('is new when nothing is found, and missing when it was published before', () => {
    expect(entryOf(draft(), []).status).toBe('new');
    const missing = entryOf(draft(), [], draft().formData);
    expect(missing.status).toBe('missing');
    expect(importStep(missing)).toBeUndefined();
  });

  it('never offers a private entry', () => {
    const entry = entryOf(draft({}, { private: true }), [event([])]);
    expect([entry.status, importStep(entry)]).toEqual(['private', undefined]);
  });

  it('is published when the file says nothing new; it can still be added and answered', () => {
    const entry = entryOf(draft(), [event([])], draft().formData);
    expect([entry.status, importStep(entry)]).toEqual(['published', 'add']);
  });

  it("isn't changed by the source's link, once kept at the end of the description (#746)", () => {
    const page = 'https://www.facebook.com/events/1/';
    const source = [['proxy', page, 'web']];
    const now = draft({ description: 'Doors at 8', source: page });
    const then = { ...now.formData, link: page, description: `Doors at 8\n${page}` };
    const published = event(source, { content: then.description });
    expect(entryOf(now, [published], then)).toMatchObject({ status: 'published', differences: [] });
    expect(entryOf(now, [published])).toMatchObject({ status: 'published', differences: [] });
  });

  it("takes over what the file changed, and keeps what's only the event's", () => {
    const image = 'https://x.example/a.jpg';
    const entry = entryOf(draft({ title: 'Gig B' }), [event([['image', image]])], draft().formData);
    expect(entry.status).toBe('changed');
    expect(fileChanges(entry)).toEqual(['title']);
    expect(importStep(entry)).toBe('update');
    expect(importStep(entry, { taken: [] })).toBe('add');
    const values = valuesWithTaken(post, entry, ['title']);
    expect(values.title).toBe('Gig B');
    expect(JSON.stringify(values)).toContain(image);
  });

  it("leaves the user's own edit alone while the file stays as it was", () => {
    const entry = entryOf(draft(), [retitled('Mine')], draft().formData);
    expect([entry.status, entry.differences]).toEqual(['published', []]);
  });

  it('asks when both the file and the user changed a field, or without a copy', () => {
    const both = entryOf(draft({ title: 'Gig B' }), [retitled('Mine')], draft().formData);
    const unknown = entryOf(draft({ title: 'Gig B' }), [event([])]);
    for (const entry of [both, unknown]) {
      expect(entry.status).toBe('changed');
      expect(fileChanges(entry)).toEqual([]);
      expect(entry.differences.map(({ id }) => id)).toEqual(['title']);
    }
  });

  it("can't turn an all-day event into a timed one", () => {
    const timed = draft(
      { when: { start: '2026-09-20T20:00', tzid: 'Europe/Prague' } },
      { allDay: false }
    );
    const entry = entryOf(timed, [event([])], draft().formData);
    expect(entry.differences).toMatchObject([{ id: 'when', isFixed: true, isFileChange: false }]);
    expect(importStep(entry)).toBe('add');
  });

  describe('found by what it says', () => {
    const like = (from: IcsDraft, theirs: SignedEvent) =>
      importEntry(post, from, {
        pubkey: ME,
        own: [],
        duplicates: eventDuplicates(eventFacts(post, from.formData), [theirs]),
      });

    it("is someone else's: added, changed by a suggestion, or published as another event", () => {
      const entry = like(draft({ title: 'Gig A live' }), event([], { pubkey: OTHER }));
      expect([entry.status, entry.isOwn, importStep(entry)]).toEqual(['elsewhere', false, 'add']);
      expect(entry.differences.map(({ id }) => id)).toEqual(['title']);
      expect(importStep(entry, { taken: ['title'] })).toBe('update');
      expect(importStep(entry, { asNew: true })).toBe('publish');
    });

    it('is their own made another way: updated there, not published again', () => {
      const own = event([]);
      const mine: SignedEvent = { ...own, tags: [['d', 'by-hand'], ...own.tags.slice(1)] };
      const entry = like(draft(), mine);
      expect([entry.status, entry.isOwn, importDTag(entry)]).toEqual([
        'published',
        true,
        'by-hand',
      ]);
    });

    it('is only named when just the place is the same', () => {
      const entry = like(draft({ title: 'Other' }), event([], { pubkey: OTHER }));
      expect([entry.status, entry.others.length]).toEqual(['new', 1]);
    });
  });
});

describe('isPastDraft', () => {
  it('goes by the last day', () => {
    const days = draft({ when: { start: '2026-09-20', end: '2026-09-22' } });
    expect(isPastDraft(days, '2026-09-22')).toBe(false);
    expect(isPastDraft(days, '2026-09-23')).toBe(true);
    expect(isPastDraft(draft(), '2026-09-21')).toBe(true);
  });
});
