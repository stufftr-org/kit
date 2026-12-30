import { CALENDAR_EVENT_MANIFEST } from '@stufftr/calendar';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { encodeNaddr, encodeNpub } from '@stufftr/core/nostr/nip19';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { datePlugin } from '@stufftr/plugin-date';
import { profilePlugin } from '@stufftr/plugin-profile';
import { createVenuePageAction, venuePlugin } from '@stufftr/plugin-venue';
import { wikiEntityPageAction, wikiEntityPickerPlugin } from '@stufftr/plugin-wiki-entity';
import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import {
  extractPrefillFromEvent,
  fieldsNotInUpdates,
  fieldUpdates,
  publishUpdateComment,
  withUpdates,
} from '@stufftr/posts';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const signed = vi.hoisted(() => [] as unknown[]);
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: async () => [],
  getPublicKey: async () => 'f'.repeat(64),
  // Else it asks real relays where the user publishes, and waits for them
  getPublishRelays: async () => ['wss://relay.example'],
  signAndPublish: async (e: object) => {
    signed.push(e);
    return { signedEvent: { ...e, id: 'c1', pubkey: 'fan' } };
  },
}));

const key = 'a'.repeat(64);
const naddr = (d: string) => `nostr:${encodeNaddr(`30818:${key}:${d}`)}`;
const ana = 'b'.repeat(64);
const bob = 'c'.repeat(64);
const bands = {
  id: 'performers',
  type: 'ref[]',
  uiPlugin: 'entity',
  metadata: { label: 'Performers' },
  mapTo: [
    { kind: 31923, target: 'tag', tagName: 'a' },
    { kind: 31923, target: 'content' },
  ],
} as unknown as PostField;
const gig = {
  ...CALENDAR_EVENT_MANIFEST,
  fields: [...CALENDAR_EVENT_MANIFEST.fields, bands],
} as NostrPostManifest;

const event: DisplayableEvent = {
  id: 'e1',
  kind: 31923,
  pubkey: 'author',
  created_at: 1,
  content: 'Two bands.\nPerformers: Slayer',
  tags: [
    ['d', 'x'],
    ['title', 'Punk night'],
    ['start', '1804276800'],
    ['start_tzid', 'Europe/Prague'],
    ['g', 'u2s1vv'],
    ['i', 'osm:node:1'],
    ['a', `30818:${key}:old-club-venue`],
    ['p', ana, '', 'host'],
    ['price', '100'],
    ['location', 'Old Club'],
  ],
};

/** Changes values as a form gives them, publishes the suggestion and shows the event with it */
async function suggest(
  changed: Record<string, unknown>,
  from = event,
  choices?: Record<string, boolean>
) {
  const original = extractPrefillFromEvent(from, gig);
  const values = { ...original, ...changed };
  const result = await publishUpdateComment({
    ...{ event: from, manifest: gig, values, original },
    ...(choices ? { choices } : {}),
  });
  const comment = result.success ? (result.data as DisplayableEvent | undefined) : undefined;
  const all = comment ? [comment] : [];
  const shown = withUpdates(from, gig, all, [], new Set(['c1']));
  return { comment, shown, values: extractPrefillFromEvent(shown, gig) };
}

beforeAll(() => {
  for (const plugin of [venuePlugin, datePlugin, profilePlugin, wikiEntityPickerPlugin])
    registerField(plugin);
});
beforeEach(() => signed.splice(0));

describe("suggesting changes to somebody's event (#965)", () => {
  it('can change every field, and says nothing when none changed', async () => {
    expect(fieldsNotInUpdates(gig, 31923)).toEqual([]);
    expect((await suggest({})).comment).toBeUndefined();
  });

  it('another venue: replaces its place, ids, name and page', async () => {
    const fuga = {
      geohash: 'u2s1xyz',
      lat: 48.1,
      lon: 17.1,
      name: 'Fuga',
      osmType: 'way',
      osmId: '7',
    };
    const { comment, shown, values } = await suggest({ location: [fuga] });
    expect(comment?.content).toBe(
      'update:location:Fuga (https://www.openstreetmap.org/way/7, geo:u2s1xyz)'
    );
    // Nothing that relays or other apps read as the comment's own place or subject
    expect(comment?.tags.map(([name]) => name)).not.toContain('g');
    expect(values.location).toMatchObject([{ name: 'Fuga', osmId: '7', geohash: 'u2s1xyz' }]);
    const text = JSON.stringify(shown.tags);
    expect(text).not.toMatch(/Old Club|old-club|osm:node:1|u2s1vv/);
    expect(shown.tags).toContainEqual(['price', '100']);
    expect(values.performers).toMatchObject([{ displayName: 'Slayer' }, { unlinked: true }]);
  });

  it('other performers, with a page and by name', async () => {
    const kreator = { dTag: 'kreator-musician', resolvedPubkey: key, externalIds: [] };
    const faust = {
      dTag: '',
      resolvedPubkey: '',
      externalIds: [],
      unlinked: true,
      displayName: 'Faust',
    };
    const { comment, shown, values } = await suggest({ performers: [kreator, faust] });
    expect(comment?.content).toBe(`update:performers:${naddr('kreator-musician')}; Faust`);
    expect(values.performers).toMatchObject([
      { dTag: 'kreator-musician' },
      { displayName: 'Faust' },
      { unlinked: true },
    ]);
    // The venue keeps its id
    expect(values.location).toMatchObject([{ osmId: '1', name: 'Old Club' }]);
    expect(values.description).toBe('Two bands.');
    expect(shown.content).not.toContain('Slayer');
    const names = new Map([[`30818:${key}:kreator-musician`, 'Kreator']]);
    expect(fieldUpdates(comment as DisplayableEvent, event, gig, names)).toEqual([
      { fieldId: 'performers', rawValue: 'Kreator, Faust' },
    ]);
  });

  it('people, a role, an end time, and a text in the same comment', async () => {
    const participants = [{ pubkey: ana, role: 'speaker' }, { pubkey: bob }];
    const when = {
      ...(extractPrefillFromEvent(event, gig).when as object),
      end: '2027-03-05T23:00',
    };
    const { comment, values } = await suggest({ participants, when, title: 'Noise night' });
    expect(comment?.content.split('\n').sort()).toEqual([
      `update:participants:nostr:${encodeNpub(ana)} (speaker); nostr:${encodeNpub(bob)}`,
      'update:title:Noise night',
      expect.stringMatching(/^update:when:\d{4}-.+ – 2027-03-05 23:00 \(Europe\/Prague\)$/),
    ]);
    expect(values).toMatchObject({ participants, title: 'Noise night', when });
  });

  it('publishes the page written for a new artist first, and links it', async () => {
    const registered = registerAction(wikiEntityPageAction);
    const faust = {
      ...{ dTag: '', resolvedPubkey: '', externalIds: [], unlinked: true, displayName: 'Faust' },
      ...{ createPage: true, filled: true, prefill: { title: 'Faust' } },
    };
    const page = vi.spyOn(wikiEntityPageAction, 'run');
    page.mockResolvedValue({ tags: [['a', `30818:${key}:faust-musician`]] });
    const { comment, values } = await suggest({ performers: [faust] });
    expect(page).toHaveBeenCalledTimes(1);
    expect(comment?.content).toBe(`update:performers:${naddr('faust-musician')}`);
    expect(values.performers).toMatchObject([{ dTag: 'faust-musician' }, {}]);
    registered();
  });

  it("publishes the venue's page when ticked, and links it (#749)", async () => {
    const registered = registerAction(createVenuePageAction);
    const run = vi.spyOn(createVenuePageAction, 'run');
    run.mockResolvedValue({ tags: [['a', `30818:${key}:old-club-prague`]] });
    const plain = { ...event, tags: event.tags.filter(([name]) => name !== 'a') };
    // Not ticked, or nobody asked (an import)
    expect((await suggest({}, plain, { 'location-page': false })).comment).toBeUndefined();
    expect((await suggest({}, plain, {})).comment).toBeUndefined();
    expect((await suggest({}, plain)).comment).toBeUndefined();
    expect(run).not.toHaveBeenCalled();
    // Ticked: also when nothing else changed
    const { comment, values } = await suggest({}, plain, { 'location-page': true });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]?.[0]).toMatchObject({ enabled: true, input: { field: 'location' } });
    expect(comment?.content).toContain(naddr('old-club-prague'));
    expect(values.location).toMatchObject([{ osmId: '1', name: 'Old Club' }]);
    // Private: its place would be public
    const hidden: DisplayableEvent = { ...plain, tags: [...plain.tags, ['-']] };
    await suggest({}, hidden, { 'location-page': true });
    expect(run).toHaveBeenCalledTimes(1);
    registered();
  });

  it('a new description keeps the performers named after it', async () => {
    const kreator = { dTag: 'kreator-musician', resolvedPubkey: key, externalIds: [] };
    const alone = await suggest({ description: 'Three bands.' });
    expect(alone.shown.content).toBe('Three bands.\nPerformers: Slayer');
    const { values } = await suggest({ description: 'Three bands.', performers: [kreator] });
    expect(values.description).toBe('Three bands.');
    expect(values.performers).toMatchObject([{ dTag: 'kreator-musician' }, {}]);
  });

  it('takes a venue away, and says nothing once the event has none', async () => {
    const { comment, shown, values } = await suggest({ location: [] });
    expect(comment?.content).toBe('update:location:-');
    expect(values.location).toBeUndefined();
    expect(shown.tags).toContainEqual(['title', 'Punk night']);
    expect(fieldUpdates(comment as DisplayableEvent, shown, gig)).toEqual([]);
  });

  it('reads what people type, and leaves the event alone when it is nothing it knows', () => {
    const typed = (content: string) => {
      const comment = { ...event, id: 'c1', kind: 1111, pubkey: 'fan', content, tags: [] };
      const shown = withUpdates(event, gig, [comment], [], new Set(['c1']));
      return { shown, updates: fieldUpdates(comment, event, gig) };
    };
    const fuga = typed('update: location: Fuga');
    expect(fuga.updates).toEqual([{ fieldId: 'location', rawValue: '📍 Fuga' }]);
    expect(fuga.shown.tags).toContainEqual(['location', 'Fuga']);
    expect(typed('update:performers:Faust; Earth, Wind & Fire').shown.content).toBe(
      'Two bands.\nPerformers: Faust\nPerformers: Earth, Wind & Fire'
    );
    for (const nonsense of ['when:soon', 'participants:Ana', 'performers:nostr:naddr1x', 'd:y'])
      expect(typed(`update:${nonsense}`)).toEqual({ shown: event, updates: [] });
  });
});
