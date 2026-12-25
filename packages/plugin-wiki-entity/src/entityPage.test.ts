import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchEvents = vi.fn();
const queryRelays = vi.fn();
const signEvent = vi.fn();
const publishToRelays = vi.fn();
vi.mock('@stufftr/signer', () => ({
  fetchEvents: (...args: unknown[]) => fetchEvents(...args),
  signEvent: (...args: unknown[]) => signEvent(...args),
  publishToRelays: (...args: unknown[]) => publishToRelays(...args),
  getPublishRelays: async (_pubkey: string, relays: string[]) => relays,
  getPublicKey: async () => author,
}));

// The slug check's quorum read (#717)
vi.mock('@stufftr/local/quorum', () => ({
  queryRelays: (...args: unknown[]) => queryRelays(...args),
}));

const author = 'b'.repeat(64);
const { createEntityPage, createsPage, forgetCreatedPages } = await import('./entityPage');

/** The action's publish: signs, then fails when no relay took it */
const publish = async (event: unknown) => {
  const signed = await signEvent(event);
  const results = await publishToRelays(signed, []);
  if (!results?.success) throw new Error('No relay accepted the event');
  return signed;
};
const artist = {
  id: 'musician',
  version: '1',
  titleTemplate: { pattern: '{title} (musician)', mode: 'raw' },
  dTagTemplate: { pattern: '{title}-(musician)', mode: 'raw' },
  fields: [
    {
      id: 'title',
      type: 'string' as const,
      uiPlugin: 'text',
      required: true,
      mapTo: [{ kind: 30818, target: 'table' as const }],
    },
    {
      id: 'genres',
      type: 'string[]' as const,
      uiPlugin: 'hashtag',
      mapTo: [{ kind: 30818, target: 'tag' as const, tagName: 't' }],
    },
  ],
};
const field = {
  id: 'performers',
  type: 'ref[]' as const,
  uiPlugin: 'entity',
  input: { entityManifest: artist, relays: ['wss://relay'] },
  mapTo: [{ kind: 31923, target: 'tag' as const, tagName: 'a' }],
};
const unlinked = (extra: Record<string, unknown> = {}) => ({
  dTag: '',
  resolvedPubkey: '',
  externalIds: ['instagram:naraka'],
  displayName: 'Naraka',
  unlinked: true as const,
  prefill: { title: 'Naraka', genres: ['metal'] },
  ...extra,
});
/** Slugs taken on the relay */
const taken = (dTags: string[]) =>
  queryRelays.mockImplementation(async (filters: { '#d': string[] }[]) =>
    dTags.includes(filters[0]?.['#d'][0] ?? '') ? [{ id: 'x' }] : []
  );

beforeEach(() => {
  vi.clearAllMocks();
  forgetCreatedPages();
  fetchEvents.mockResolvedValue([]);
  taken([]);
  signEvent.mockImplementation(async (e: object) => ({ ...e, pubkey: author, id: 'i', sig: 's' }));
  publishToRelays.mockResolvedValue({ success: 1 });
});

describe('createsPage', () => {
  it('creates pages of named unlinked entities with links, unless unticked', () => {
    expect(createsPage(unlinked())).toBe(true);
    expect(createsPage(unlinked({ createPage: false }))).toBe(false);
    // A name alone: only when ticked (namesakes)
    expect(createsPage(unlinked({ externalIds: [] }))).toBe(false);
    expect(createsPage(unlinked({ externalIds: [], createPage: true }))).toBe(true);
    // The nameless value that only keeps an edited event's links
    expect(createsPage(unlinked({ displayName: undefined }))).toBe(false);
    expect(createsPage({ dTag: 'x', resolvedPubkey: author, externalIds: [] })).toBe(false);
  });
});

describe('createEntityPage', () => {
  it("publishes the page from the entity's prefill and links it", async () => {
    const tags = await createEntityPage(unlinked(), field as never, publish);
    expect(tags).toEqual([['a', `30818:${author}:naraka-musician`]]);
    const page = signEvent.mock.calls[0]?.[0] as { kind: number; tags: string[][] };
    expect(page.kind).toBe(30818);
    expect(page.tags).toContainEqual(['d', 'naraka-musician']);
    expect(page.tags).toContainEqual(['title', 'Naraka (musician)']);
  });

  it('publishes nothing when unticked', async () => {
    expect(
      await createEntityPage(unlinked({ createPage: false }), field as never, publish)
    ).toEqual([]);
    expect(signEvent).not.toHaveBeenCalled();
  });

  it('links a page of its type published meanwhile (by its links)', async () => {
    fetchEvents.mockResolvedValueOnce([
      { kind: 30818, pubkey: 'c'.repeat(64), created_at: 1, tags: [['d', 'naraka-venue']] },
      { kind: 30818, pubkey: 'c'.repeat(64), created_at: 1, tags: [['d', 'naraka-musician']] },
    ]);
    const tags = await createEntityPage(unlinked(), field as never, publish);
    expect(tags).toEqual([['a', `30818:${'c'.repeat(64)}:naraka-musician`]]);
    expect(signEvent).not.toHaveBeenCalled();
  });

  it("gives a taken slug a qualifier, and never overwrites another entity's page", async () => {
    taken(['naraka-musician']);
    const tags = await createEntityPage(unlinked(), field as never, publish);
    expect(tags).toEqual([['a', `30818:${author}:naraka-metal-musician`]]);
    // Another Naraka (not the one just created here): no free slug left
    forgetCreatedPages();
    taken(['naraka-musician', 'naraka-metal-musician']);
    await expect(createEntityPage(unlinked(), field as never, publish)).rejects.toThrow('Naraka');
    expect(signEvent).toHaveBeenCalledTimes(1);
  });

  it('links the page an earlier try made when the post failed, without another', async () => {
    const first = await createEntityPage(
      unlinked({ externalIds: [], createPage: true }),
      field as never,
      publish
    );
    taken(['naraka-musician']);
    const again = await createEntityPage(
      unlinked({ externalIds: [], createPage: true }),
      field as never,
      publish
    );
    expect(again).toEqual(first);
    expect(signEvent).toHaveBeenCalledTimes(1);
  });

  it("links the user's own page with the entity's name at its slug (e.g. after a reload)", async () => {
    taken(['naraka-musician']);
    const own = (pubkey: string) => ({
      kind: 30818,
      pubkey,
      created_at: 1,
      tags: [
        ['d', 'naraka-musician'],
        ['title', 'Naraka (musician)'],
        ['i', 'instagram:naraka'],
      ],
    });
    fetchEvents.mockImplementation(async (filter: { '#d'?: string[] }) =>
      filter['#d'] ? [own(author)] : []
    );
    expect(await createEntityPage(unlinked(), field as never, publish)).toEqual([
      ['a', `30818:${author}:naraka-musician`],
    ]);
    expect(signEvent).not.toHaveBeenCalled();
    // Someone else's page with that name is another entity's: a qualified slug instead
    fetchEvents.mockImplementation(async (filter: { '#d'?: string[] }) =>
      filter['#d'] ? [own('c'.repeat(64))] : []
    );
    expect(await createEntityPage(unlinked(), field as never, publish)).toEqual([
      ['a', `30818:${author}:naraka-metal-musician`],
    ]);
  });

  it('fails when no relay took the page, so the post is not published', async () => {
    publishToRelays.mockResolvedValue({ success: 0 });
    await expect(createEntityPage(unlinked(), field as never, publish)).rejects.toThrow(
      'Could not publish the page of Naraka: No relay accepted'
    );
  });
});
