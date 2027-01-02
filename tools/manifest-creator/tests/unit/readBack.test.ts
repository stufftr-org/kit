/**
 * Every example post type published and read back, as when it is edited: its fields get the values
 * they wrote, also where several write the same tag (#752)
 */
import '@stufftr/list/web';
import '@stufftr/plugin-date/web';
import '@stufftr/plugin-geo/web';
import '@stufftr/plugin-group/web';
import '@stufftr/plugin-hashtag/web';
import '@stufftr/plugin-identifier/web';
import '@stufftr/plugin-links/web';
import '@stufftr/plugin-markdown/web';
import '@stufftr/plugin-media/web';
import '@stufftr/plugin-payment/web';
import '@stufftr/plugin-profile/web';
import '@stufftr/plugin-qr/web';
import '@stufftr/plugin-reference/web';
import '@stufftr/plugin-stars/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/plugin-wiki-entity/web';
import '@stufftr/web/built-in-fields';
import '@stufftr/web/components';
import '@stufftr/calendar/components';
import '@stufftr/wiki/components';
import { decodeGeohash } from '@stufftr/core/helpers/geohash';
import { groupManifest } from '@stufftr/manifest/groupFields';
import { refAddresses } from '@stufftr/manifest/refValues';
import type { PostField } from '@stufftr/manifest/types';
import { buildPostEvents, valuesFromEvents } from '@stufftr/posts';
import { manifestToWikiEvent, wikiEventToManifestData } from '@stufftr/wiki';
import { describe, expect, it } from 'vitest';
import { ARTIST_ENVELOPE } from '../../../../examples/gigs/src/lib/artistManifest';
import { loadExample } from '../../lib/exampleLoad';
import { EXAMPLE_PARENTS } from '../../lib/examples';

const pubkey = 'a'.repeat(64);
const image = (id: string) => `https://files.example/${id}.jpg`;

/** Values by field id, where the field's plugin alone doesn't say what fits */
const BY_ID: Record<string, unknown> = {
  link: 'https://tickets.example/insufa',
  source: 'https://facebook.example/events/1',
  place: 'Second floor',
  type: 'brewpub',
  style: 'american-light-lager',
  external_ids: 'untappd:1',
  format: 'ep',
  // With the points `chapter-ratings` reads from it
  text: '## Barva\n9/10\n\n## Aroma\n17,5/20',
};

/** A value for a field, by its plugin; one of its own, so another field's is noticed */
function sample(field: PostField, format?: string): unknown {
  const { id, uiPlugin, input } = field;
  if (id in BY_ID) return BY_ID[id];
  const { linkOnly, prefix } = (input ?? {}) as { linkOnly?: boolean; prefix?: string };
  switch (uiPlugin) {
    case 'stars':
      return 4;
    // Those of `text`, which it is attached to
    case 'chapter-ratings':
      return { color: 9, aroma: 17.5 };
    case 'geo':
      return 'u2fkbnh';
    case 'number':
      return 7;
    case 'links':
      return [`https://${id}.example/page`];
    case 'group':
      return [
        Object.fromEntries(groupManifest(field).fields.map((f) => [f.id, sample(f, format)])),
      ];
    case 'hashtag':
      return ['one', 'two'];
    case 'list':
      return ['bars'];
    case 'media':
      return [image(id)];
    case 'reference':
      return [`https://${id}.example/page`];
    case 'profile':
      return [{ pubkey: 'b'.repeat(64) }];
    case 'identifier':
      return `${prefix}:${id}-1`;
    case 'date':
      if (format === 'all-day') return { start: '2026-12-31' };
      if (format === 'timed') return { start: '2026-12-31T19:30', tzid: 'Europe/Prague' };
      return { start: '2026-12-31T19:30' };
    case 'entity':
      return [{ dTag: `${id.replace(/_/g, '-')}-page`, resolvedPubkey: pubkey, externalIds: [] }];
    case 'venue': {
      const place = { ...PLACE, wikiEntity: { pubkey, dTag: `${id.replace(/_/g, '-')}-venue` } };
      return linkOnly ? [place] : [PLACE];
    }
    default:
      return `Some ${id}`;
  }
}

/** A place as its field reads it back */
const PLACE = {
  geohash: 'u2fkbnh',
  ...decodeGeohash('u2fkbnh'),
  name: 'U Fleku',
  osmType: 'node',
  osmId: '1',
  level: 'place',
};

describe('publishing and reading back', () => {
  for (const example of EXAMPLE_PARENTS) {
    const { post } = loadExample(example);
    if (!post) throw new Error(`${example.id} doesn't load`);
    // Wiki pages: below
    if (post.fields.every((f) => f.mapTo.some((t) => t.kind === 30818))) continue;
    for (const format of post.publishFormats ?? [undefined]) {
      if (format?.kinds.length === 0) continue;
      it(`${example.id} ${format?.id ?? ''}`, () => {
        const values = Object.fromEntries(post.fields.map((f) => [f.id, sample(f, format?.id)]));
        const built = buildPostEvents(post, values, { pubkey, selectedFormatId: format?.id ?? '' });
        if (!('bundle' in built)) throw new Error(JSON.stringify(built.validationError));
        const events = built.bundle.events.map((e) => ({ ...e, id: '1'.repeat(64), sig: '' }));
        const read = valuesFromEvents(post, events as never);
        const kinds = events.map((e) => e.kind);
        // Lists are the user's own events, not the post's tags
        const written = post.fields.filter(
          (f) => f.uiPlugin !== 'list' && f.mapTo.some((t) => kinds.includes(t.kind))
        );
        // A field that only links a venue's page writes and reads its address
        const isLink = (f: PostField) => f.input?.linkOnly === true;
        const of = (from: Record<string, unknown>) =>
          Object.fromEntries(
            written.map((f) => [f.id, isLink(f) ? refAddresses(from[f.id]) : from[f.id]])
          );
        expect(of(read)).toEqual(of(values));

        // Edited without a change, the post is the same
        const again = buildPostEvents(
          post,
          {
            ...values,
            ...of(read),
            ...Object.fromEntries(written.filter(isLink).map((f) => [f.id, read[f.id]])),
          },
          { pubkey, selectedFormatId: format?.id ?? '' }
        );
        if (!('bundle' in again)) throw new Error(JSON.stringify(again.validationError));
        const tagsOf = (bundle: typeof built.bundle) =>
          bundle.events.map((e) => e.tags.filter(([name]) => name !== 'd' && name !== 'alt'));
        expect(tagsOf(again.bundle)).toEqual(tagsOf(built.bundle));
      });
    }
  }

  // Wiki pages are written and read by `@stufftr/wiki`; the gigs' artist page too (#495, #97)
  for (const example of [...EXAMPLE_PARENTS, ARTIST_ENVELOPE]) {
    const { post } = loadExample(example);
    if (!post?.fields.every((f) => f.mapTo.some((t) => t.kind === 30818))) continue;
    it(`${example.id}, a wiki page`, () => {
      const values = Object.fromEntries(post.fields.map((f) => [f.id, sample(f)]));
      const page = (data: Record<string, unknown>) => {
        const event = manifestToWikiEvent(post, data);
        return { ...event, id: '1'.repeat(64), pubkey, sig: '' };
      };
      const read = wikiEventToManifestData(page(values) as never, post);
      // Places and links to other pages are read from tags several fields may share
      const plain = post.fields.filter((f) => !['venue', 'entity'].includes(f.uiPlugin));
      // One value of a list may read as the value
      const of = (from: Record<string, unknown>) => plain.map((f) => [f.id, [from[f.id]].flat()]);
      expect(of(read)).toEqual(of(values));
      expect(page(read).content).toBe(page(values).content);
    });
  }

  // Fields of an event that write the same tag: each reads its own, also when others are empty
  describe('fields sharing a tag name (#752)', () => {
    const example = EXAMPLE_PARENTS.find((e) => e.id === 'calendar-event-v1');
    const post = example && loadExample(example).post;
    const readBack = (given: Record<string, unknown>) => {
      if (!post) throw new Error("The calendar event doesn't load");
      const values = { title: 'Insufa', when: { start: '2026-12-31' }, ...given };
      const built = buildPostEvents(post, values, { pubkey, selectedFormatId: 'all-day' });
      if (!('bundle' in built)) throw new Error(JSON.stringify(built.validationError));
      const events = built.bundle.events.map((e) => ({ ...e, id: '1'.repeat(64), sig: '' }));
      const { link, source, place, location } = valuesFromEvents(post, events as never);
      // An empty field reads as null or undefined
      return Object.fromEntries(
        Object.entries({ link, source, place, location }).map(([id, v]) => [id, v ?? undefined])
      );
    };
    const source = 'https://facebook.example/events/1';

    it('reads a source without a link', () => {
      expect(readBack({ source })).toMatchObject({ link: undefined, source });
    });
    it('reads a link that is the source too', () => {
      expect(readBack({ link: source, source })).toMatchObject({ link: source, source });
    });
    it('reads a link without a source', () => {
      expect(readBack({ link: source }).link).toBe(source);
      expect(readBack({ link: source }).source).toBeUndefined();
    });
    it("reads a venue without a place text, and doesn't take its name for one", () => {
      expect(readBack({ location: [PLACE] })).toMatchObject({
        place: undefined,
        location: [PLACE],
      });
    });
    it('reads a place text without a venue', () => {
      expect(readBack({ place: 'Second floor' }).place).toBe('Second floor');
    });
  });
});
