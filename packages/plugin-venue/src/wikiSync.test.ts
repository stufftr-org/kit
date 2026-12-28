import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configureVenuePlugin } from './googleEmbed';

vi.mock('@stufftr/map', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@stufftr/map')>()),
  fetchOsmElement: vi.fn(),
}));
vi.mock('@stufftr/signer', () => ({
  fetchEvents: vi.fn(),
  signEvent: vi.fn(async (event: object) => ({ ...event, id: 'new', pubkey: 'me', sig: 'sig' })),
  publishToRelays: vi.fn(async () => ({ success: 1, failed: 0, results: [] })),
  getPublishRelays: vi.fn(async (_pk: string, relays: string[]) => relays),
}));
vi.mock('@stufftr/wiki', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@stufftr/wiki')>()),
  fetchEntityVersions: vi.fn(async () => []),
  checkEntityDTag: vi.fn(async () => 'free'),
}));

import { registerManifest } from '@stufftr/manifest/registered';
import { fetchOsmElement } from '@stufftr/map';
import { fetchEvents, signEvent } from '@stufftr/signer';
import { checkEntityDTag, fetchEntityVersions } from '@stufftr/wiki';
import { osm, venue, venueManifest } from './fixtures.testHelpers';
import { syncsVenuePage } from './wikiEntity';
import { syncVenueEntity } from './wikiSync';

/** What the `create-venue-page` action does: the author's choice, the declaration's input */
const sync = (
  value: typeof venue,
  f: Parameters<typeof syncVenueEntity>[1],
  input: Record<string, unknown> = {},
  enabled?: boolean
) =>
  syncVenueEntity(value, f, {
    sync: syncsVenuePage(f, input, enabled),
    publish: async (event) => signEvent(event as never) as never,
  });

const field = {
  id: 'venue',
  type: 'geo[]',
  uiPlugin: 'venue',
  input: { value: { schema: { maxItems: 1 } }, wikiEntity: 'venue-entity-test' },
} as never;

const existing = (version: number, extra: string[][] = []) => ({
  id: 'old',
  pubkey: 'them',
  sig: 's',
  kind: 30818,
  created_at: 1,
  content: 'Community text about the café.',
  tags: [
    ['d', 'cafe-louvre-prague-venue'],
    ['title', 'Café Louvre (Prague)'],
    ['i', 'osm:node:123'],
    ['source', 'OpenStreetMap', 'https://www.openstreetmap.org/copyright', `node/123/v${version}`],
    ...extra,
  ],
});

const signedTags = () => (signEvent as Mock).mock.calls[0]?.[0]?.tags as string[][];

describe('syncVenueEntity', () => {
  beforeEach(() => {
    registerManifest(venueManifest);
    vi.clearAllMocks();
    (fetchOsmElement as Mock).mockResolvedValue(osm(5));
    (fetchEvents as Mock).mockResolvedValue([]);
    (fetchEntityVersions as Mock).mockResolvedValue([]);
    (checkEntityDTag as Mock).mockResolvedValue('free');
  });

  it('reads and publishes on the relays it is given (review 6472229869)', async () => {
    const relays = ['wss://wiki.example'];
    const published: string[][] = [];
    await syncVenueEntity(venue, field, {
      sync: true,
      relays,
      publish: async (event, to) => {
        published.push(to ?? []);
        return signEvent(event as never) as never;
      },
    });
    expect(published).toEqual([relays]);
    for (const call of (fetchEvents as Mock).mock.calls) expect(call[1]).toEqual(relays);
  });

  it('creates a missing entity from OSM and links the post to it', async () => {
    const tags = await sync(venue, field);
    expect(tags).toEqual([['a', '30818:me:café-louvre-prague-venue']]);
    const created = signedTags();
    expect(created).toContainEqual(['d', 'café-louvre-prague-venue']);
    expect(created).toContainEqual(['title', 'Café Louvre (Prague)']);
    expect(created).toContainEqual(['i', 'osm:node:123']);
    expect(created).toContainEqual(['g', 'u2']);
    expect(created).toContainEqual(['t', 'cafe']);
    expect(created).toContainEqual([
      'source',
      'OpenStreetMap',
      'https://www.openstreetmap.org/copyright',
      'node/123/v5',
    ]);
  });

  it('publishes a page someone wrote, only when the venue has none (#509)', async () => {
    const written = {
      values: { name: 'Louvre Café' },
      title: 'Louvre',
      dTag: 'louvre',
      aiDraft: true,
    };
    const publish = async (event: object) => signEvent(event as never) as never;
    await syncVenueEntity(venue, field, { sync: true, publish, written });
    const tags = signedTags();
    expect(tags).toContainEqual(['d', 'louvre']);
    expect(tags).toContainEqual(['title', 'Louvre']);
    expect(tags).toContainEqual(['i', 'osm:node:123']);
    expect(tags).toContainEqual(['l', 'ai-draft', 'stufftr.ai']);
    expect((signEvent as Mock).mock.calls[0]?.[0]?.content).toContain('Louvre Café');

    vi.mocked(signEvent).mockClear();
    (fetchEvents as Mock).mockResolvedValue([existing(4)]);
    await syncVenueEntity(venue, field, { sync: true, publish, written });
    expect(signEvent).not.toHaveBeenCalled();
  });

  it('links the page at a taken slug when it is this venue (e.g. just created by another field)', async () => {
    (checkEntityDTag as Mock).mockResolvedValue('taken');
    (fetchEntityVersions as Mock).mockImplementation(async (dTag: string) =>
      dTag === 'café-louvre-prague-venue'
        ? [
            {
              ...existing(5),
              pubkey: 'me',
              tags: [
                ['d', dTag],
                ['i', 'osm:node:123'],
              ],
            },
          ]
        : []
    );
    const tags = await sync(venue, field);
    expect(tags).toEqual([['a', '30818:me:café-louvre-prague-venue']]);
    expect(signEvent).not.toHaveBeenCalled();
  });

  it('refuses a slug another venue has, instead of picking a qualifier', async () => {
    (checkEntityDTag as Mock).mockResolvedValue('taken');
    await expect(sync(venue, field)).rejects.toThrow(/already uses "café-louvre-prague-venue"/);
    expect(signEvent).not.toHaveBeenCalled();
  });

  it('uses the slug the user edited, keeping the type suffix', async () => {
    await sync({ ...venue, wikiSlug: 'Café Louvre Národní' }, field);
    expect(signedTags()).toContainEqual(['d', 'café-louvre-národní-venue']);
    expect(signedTags()).toContainEqual(['title', 'Café Louvre (Prague)']);
  });

  it('keeps the plain slug when the check stays unknown, and retries first', async () => {
    (checkEntityDTag as Mock).mockResolvedValue('unknown');
    await sync(venue, field);
    expect(signedTags()).toContainEqual(['d', 'café-louvre-prague-venue']);
    expect(checkEntityDTag).toHaveBeenCalledTimes(2);
  });

  it('only links an entity that is up to date with OSM', async () => {
    (fetchEvents as Mock).mockResolvedValue([existing(5)]);
    (fetchEntityVersions as Mock).mockResolvedValue([existing(5)]);
    const tags = await sync(venue, field);
    expect(tags).toEqual([['a', '30818:them:cafe-louvre-prague-venue']]);
    expect(signEvent).not.toHaveBeenCalled();
  });

  it('updates OSM fields when OSM changed, keeping community text and other IDs', async () => {
    const old = existing(3, [['i', 'gplace:abc']]);
    (fetchEvents as Mock).mockResolvedValue([old]);
    (fetchEntityVersions as Mock).mockResolvedValue([old]);
    (fetchOsmElement as Mock).mockResolvedValue(osm(5, { website: 'https://new.example' }));
    await sync(venue, field);
    const event = (signEvent as Mock).mock.calls[0]?.[0];
    expect(event.content).toContain('Community text about the café.');
    expect(event.content).toContain('https://new.example');
    expect(event.tags).toContainEqual(['d', 'cafe-louvre-prague-venue']);
    expect(event.tags).toContainEqual(['i', 'gplace:abc']);
    expect(event.tags.filter((t: string[]) => t[0] === 'source')).toEqual([
      ['source', 'OpenStreetMap', 'https://www.openstreetmap.org/copyright', 'node/123/v5'],
    ]);
  });

  it('accepts the entity manifest inline, without registering it', async () => {
    const tags = await sync(venue, {
      id: 'venue',
      type: 'geo[]',
      uiPlugin: 'venue',
      input: {
        value: { schema: { maxItems: 1 } },
        wikiEntity: { ...venueManifest, id: 'inline-venue-entity' },
      },
    } as never);
    expect(tags[0]?.[0]).toBe('a');
    expect(signedTags()).toContainEqual(['d', 'café-louvre-prague-venue']);
  });

  it('creates nothing when the user opted out', async () => {
    expect(await sync(venue, field, {}, false)).toEqual([]);
    expect(signEvent).not.toHaveBeenCalled();
  });

  it('only links an existing page when the user opted out, without updating it', async () => {
    const old = existing(3);
    (fetchEvents as Mock).mockResolvedValue([old]);
    (fetchEntityVersions as Mock).mockResolvedValue([old]);
    (fetchOsmElement as Mock).mockResolvedValue(osm(5));
    const tags = await sync(venue, field, {}, false);
    expect(tags).toEqual([['a', expect.stringMatching(/^30818:.*:cafe-louvre-prague-venue$/)]]);
    expect(signEvent).not.toHaveBeenCalled();
  });

  it("follows the app's createPages (imports: link only) and the declaration's default", async () => {
    configureVenuePlugin({ createPages: false });
    expect(await sync(venue, field)).toEqual([]);
    expect(signEvent).not.toHaveBeenCalled();
    configureVenuePlugin({ createPages: undefined });
    expect(await sync(venue, field, { default: false })).toEqual([]);
    expect(await sync(venue, field, { default: false }, true)).toHaveLength(1);
  });

  it.each([
    ['required', { required: true }, {}, [{ kind: 1 }]],
    ['linkOnly on a wiki page', {}, { linkOnly: true }, [{ kind: 30818 }]],
  ])('ignores the opt-out when the page is required (%s)', async (_, input, fieldInput, mapTo) => {
    const required = {
      id: 'venue',
      type: 'geo[]',
      uiPlugin: 'venue',
      input: { value: { schema: { maxItems: 1 } }, wikiEntity: 'venue-entity-test', ...fieldInput },
      mapTo,
    } as never;
    const tags = await sync(venue, required, input, false);
    expect(tags[0]?.[0]).toBe('a');
    expect(signEvent).toHaveBeenCalled();
  });

  it('makes no page for a venue in a role of a post unless the author wants one', async () => {
    const inRole = {
      id: 'tasting_at',
      type: 'geo[]',
      uiPlugin: 'venue',
      input: { wikiEntity: 'venue-entity-test', linkOnly: true },
      mapTo: [{ kind: 1, target: 'tag', tagName: 'a' }],
    } as never;
    expect(await sync(venue, inRole, { default: false })).toEqual([]);
    expect(signEvent).not.toHaveBeenCalled();
  });
});
