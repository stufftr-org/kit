import { datePlugin } from '@stufftr/plugin-date';
import { registerField } from '@stufftr/plugins/fields';
import { beforeEach, describe, expect, it, vi } from 'vitest';

registerField(datePlugin);

const ME = 'a'.repeat(64);
const mocks = vi.hoisted(() => ({
  fetchEvents: vi.fn(),
  publishPost: vi.fn(),
  publishRsvp: vi.fn(),
  user: undefined as string | undefined,
  kept: new Map<string, unknown>(),
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: mocks.fetchEvents,
  getPublishRelays: async () => ['wss://mine.example'],
  knownPublicKey: () => mocks.user,
  getPublicKey: async () => {
    mocks.user = ME;
    return ME;
  },
}));
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  publishPost: mocks.publishPost,
}));
vi.mock('./rsvpRelays', () => ({ publishRsvp: mocks.publishRsvp }));
vi.mock('@stufftr/local', async (original) => {
  const read = async (_: unknown, key: string) => ({ success: true, data: mocks.kept.get(key) });
  const write = async (_: unknown, key: string, value: unknown) => {
    mocks.kept.set(key, value);
    return { success: true, data: undefined };
  };
  return {
    ...(await original<typeof import('@stufftr/local')>()),
    readKeptValue: read,
    readKept: read,
    writeKeptValue: write,
    writeKept: write,
  };
});

const { createImportStore, importRows } = await import('./importStore');

const vevent = (uid: string, title: string) =>
  `BEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${title}\r\nDTSTART;VALUE=DATE:20990301\r\nEND:VEVENT\r\n`;
const file = (...entries: string[]) => ({
  text: async () => `BEGIN:VCALENDAR\r\n${entries.join('')}END:VCALENDAR`,
});
const event = (d: string, title: string) => ({
  id: d,
  sig: '',
  kind: 31922,
  pubkey: ME,
  created_at: 1,
  content: '',
  tags: [
    ['d', d],
    ['title', title],
    ['start', '2099-03-01'],
  ],
});
const groups = (store: ReturnType<typeof createImportStore>) =>
  importRows(store.get()).map(({ group }) => group);

beforeEach(() => {
  mocks.user = ME;
  mocks.kept.clear();
  mocks.fetchEvents.mockReset().mockResolvedValue([]);
  mocks.publishRsvp.mockReset().mockResolvedValue({ success: true, data: undefined });
  mocks.publishPost.mockReset().mockImplementation(async ({ dTag, values }) => ({
    events: [event(dTag, values.title)],
    afterPublishErrors: [],
  }));
});

describe('createImportStore', () => {
  it('works without a UI: opens a file, publishes with an answer, keeps the action', async () => {
    const store = createImportStore();
    const changed = vi.fn();
    store.subscribe(changed);
    await store.open(file(vevent('1', 'Kreator'), vevent('2', 'Sodom')));
    expect(groups(store)).toEqual(['new', 'new']);
    expect(changed).toHaveBeenCalled();

    store.tick('1', true);
    await store.runNew(store.get().ticked, { calendars: null, answer: 'accepted', name: 'Go' });
    expect(mocks.publishPost).toHaveBeenCalledTimes(1);
    expect(mocks.publishRsvp).toHaveBeenCalledTimes(1);
    expect(groups(store)).toEqual(['published', 'new']);
    expect(store.get().ticked).toEqual([]);
    expect(store.get().settings.actions).toMatchObject([{ name: 'Go', answer: 'accepted' }]);
  });

  it("publishes nothing when signing in shows an entry isn't what it seemed", async () => {
    mocks.user = undefined;
    const store = createImportStore();
    await store.open(file(vevent('1', 'Kreator')));
    mocks.fetchEvents.mockImplementation(async (filter) =>
      Array.isArray(filter) ? [] : [event('ics:1', 'Kreator')]
    );
    await store.run(['1']);
    expect(mocks.publishPost).not.toHaveBeenCalled();
    expect(store.get().isRechecked).toBe(true);
    expect(groups(store)).toEqual(['published']);
  });

  it('says what failed: a file not read, an entry not published', async () => {
    const store = createImportStore();
    await store.open({ text: () => Promise.reject(new Error('gone')) });
    expect(store.get().problem).toEqual({ type: 'notRead', reason: 'gone' });
    mocks.publishPost.mockRejectedValue(new Error('no relay'));
    await store.open(file(vevent('1', 'Kreator')));
    await store.run(['1']);
    expect(store.get().problem).toBeUndefined();
    expect(store.get().results['1']).toEqual(new Error('no relay'));
    expect(groups(store)).toEqual(['new']);
  });

  it('skips entries and lists them again when asked', async () => {
    const store = createImportStore();
    await store.open(file(vevent('1', 'Kreator')));
    await store.skip(['1'], true);
    expect(importRows(store.get())).toMatchObject([{ group: 'skipped', isShown: false }]);
    store.setHidden([]);
    expect(importRows(store.get())).toMatchObject([{ group: 'skipped', isShown: true }]);
  });
});
