import { datePlugin } from '@stufftr/plugin-date';
import { registerField } from '@stufftr/plugins/fields';
import type { SignedEvent } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

registerField(datePlugin);

const ME = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);
const CALENDAR = `31924:${ME}:techno`;

const mocks = vi.hoisted(() => ({
  fetchEvents: vi.fn(),
  publishPost: vi.fn(),
  publishUpdateComment: vi.fn(),
  publishRsvp: vi.fn(),
  saveToChoices: vi.fn(),
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: mocks.fetchEvents,
  getPublishRelays: async () => ['wss://mine.example'],
}));
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  publishPost: mocks.publishPost,
  publishUpdateComment: mocks.publishUpdateComment,
}));
vi.mock('@stufftr/list', async (original) => ({
  ...(await original<typeof import('@stufftr/list')>()),
  saveToChoices: mocks.saveToChoices,
}));
vi.mock('./rsvpRelays', () => ({ publishRsvp: mocks.publishRsvp }));

const { CALENDAR_EVENT_MANIFEST: post } = await import('./calendarManifest');
const { findImportEntries, publishImport } = await import('./importPublish');

const draft = (uid: string, title: string, isPrivate = false) => ({
  uid,
  dTag: `ics:${uid}`,
  allDay: true,
  private: isPrivate,
  formData: { title, when: { start: '2026-09-20' } },
});
const event = (d: string, title: string, pubkey: string) =>
  ({
    id: d,
    sig: '',
    kind: 31922,
    pubkey,
    created_at: 1,
    content: '',
    tags: [
      ['d', d],
      ['title', title],
      ['start', '2026-09-20'],
    ],
  }) as SignedEvent;

const target = { post, tags: { t: ['prague'] } };

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.fetchEvents.mockResolvedValue([]);
  mocks.publishPost.mockImplementation(async ({ dTag, values }) => ({
    events: [event(dTag, values.title, ME)],
    afterPublishErrors: [],
  }));
  mocks.publishRsvp.mockResolvedValue({ success: true });
  mocks.publishUpdateComment.mockResolvedValue({ success: true });
  mocks.saveToChoices.mockResolvedValue(undefined);
});

describe('findImportEntries', () => {
  it('asks for all entries at once, and tells relays nothing about private ones', async () => {
    mocks.fetchEvents.mockImplementation(async (filter) =>
      Array.isArray(filter) ? [event('x', 'Slayer', OTHER)] : [event('ics:1', 'Kreator', ME)]
    );
    const drafts = [
      draft('1', 'Kreator'),
      draft('2', 'Slayer'),
      draft('3', 'Sodom'),
      draft('4', 'Doctor', true),
    ];
    const entries = await findImportEntries(target, drafts, { pubkey: ME });
    expect(entries.map(({ status }) => status)).toEqual([
      'published',
      'elsewhere',
      'new',
      'private',
    ]);
    expect(mocks.fetchEvents).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(mocks.fetchEvents.mock.calls)).not.toContain('ics:4');
  });
});

describe('publishImport', () => {
  const run = async (more: object = {}) => {
    mocks.fetchEvents.mockImplementation(async (filter) =>
      Array.isArray(filter) ? [event('x', 'Slayer', OTHER)] : []
    );
    const entries = await findImportEntries(
      target,
      [draft('1', 'Kreator'), draft('2', 'Slayer'), draft('3', 'Sodom')],
      { pubkey: ME }
    );
    return publishImport({
      target,
      entries,
      action: { calendars: [CALENDAR], answer: 'tentative' },
      ...more,
    });
  };

  it("publishes the new, adds the one that's there, answers each and fills calendars once", async () => {
    const report = await run();
    expect(report.done.map(({ step }) => step)).toEqual(['publish', 'add', 'publish']);
    expect(report.failed).toEqual([]);
    expect(mocks.publishPost.mock.calls[0]?.[0]).toMatchObject({
      dTag: 'ics:1',
      format: 'all-day',
      extraTags: 't:prague',
    });
    const addresses = [`31922:${ME}:ics:1`, `31922:${OTHER}:x`, `31922:${ME}:ics:3`];
    expect(mocks.publishRsvp.mock.calls.map(([address]) => address)).toEqual(addresses);
    expect(mocks.saveToChoices).toHaveBeenCalledTimes(1);
    const [choices, items] = mocks.saveToChoices.mock.calls[0] ?? [];
    expect(choices).toEqual([{ address: CALENDAR }]);
    expect(items.map(({ value }: { value: string }) => value)).toEqual(addresses);
  });

  it('goes on after one that fails, and says which', async () => {
    mocks.publishPost.mockRejectedValueOnce(new Error('rejected'));
    const report = await run();
    expect(report.failed).toMatchObject([{ uid: '1', error: { message: 'rejected' } }]);
    expect(report.done.map(({ uid }) => uid)).toEqual(['2', '3']);
  });

  it("suggests better data for someone else's event in a comment", async () => {
    await run({ choices: { 2: { taken: ['title'] } } });
    expect(mocks.publishUpdateComment).toHaveBeenCalledWith(
      expect.objectContaining({ event: expect.objectContaining({ pubkey: OTHER }) })
    );
    expect(mocks.publishPost).toHaveBeenCalledTimes(2);
  });

  it('stops before the next entry', async () => {
    const stop = new AbortController();
    const report = await run({ signal: stop.signal, onDone: () => stop.abort() });
    expect(report.done.map(({ uid }) => uid)).toEqual(['1']);
    expect(mocks.saveToChoices).toHaveBeenCalledTimes(1);
  });

  it("updates the user's event at its own address, tagging only what is missing", async () => {
    const mine = event('ics:1', 'Kreator', ME);
    mine.tags.push(['t', 'prague']);
    mocks.fetchEvents.mockImplementation(async (filter) => (Array.isArray(filter) ? [] : [mine]));
    const entries = await findImportEntries(target, [draft('1', 'Kreator live')], {
      pubkey: ME,
      copies: { 1: draft('1', 'Kreator').formData },
    });
    await publishImport({ target, entries });
    const [request] = mocks.publishPost.mock.calls[0] ?? [];
    expect(request).toMatchObject({ dTag: 'ics:1', editing: true });
    expect(request.values.title).toBe('Kreator live');
    expect(request.extraTags).toBeUndefined();
  });
});
