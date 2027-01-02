/**
 * #698: every manifest in the repo publishes the same events after its move to the new format.
 * The events were recorded from the format 2 manifests before format 2 was removed
 * (`manifestEvents.fixture.json`): for each manifest, values made from its fields' types, and the
 * coordinator's events for each of its publish formats. Each envelope's post (its parents merged)
 * must publish the same events from the same values. Entries with a `note` were recorded again
 * once, as decided on #698: the post's order is its `children`, so five manifests publish the same
 * tags and values in another order, and venue media moved to the shared media type's single field
 * (Q38 on #691). The reviews' were again in #1004, for their new kind; the notes beside them are the same.
 * They are the compatibility tests of ADR-0024 (Proposed): a later change to a component must still
 * publish these the same, or ship a migration that does.
 */
import '@stufftr/list/stub';
import '@stufftr/plugin-date/stub';
import '@stufftr/plugin-geo/stub';
import '@stufftr/plugin-group/stub';
import '@stufftr/plugin-hashtag/stub';
import '@stufftr/plugin-identifier/stub';
import '@stufftr/plugin-links/stub';
import '@stufftr/plugin-markdown/stub';
import '@stufftr/plugin-media/stub';
import '@stufftr/plugin-payment/stub';
import '@stufftr/plugin-profile/stub';
import '@stufftr/plugin-qr/stub';
import '@stufftr/plugin-reference/stub';
import '@stufftr/plugin-stars/stub';
import '@stufftr/plugin-venue/stub';
import '@stufftr/plugin-wiki-entity/stub';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { coordinateEvents } from '@stufftr/manifest/coordinator';
import type { FormData, NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { sourcePosts } from './manifestSources';

const FIXTURE = path.join(__dirname, 'manifestEvents.fixture.json');
const PUBKEY = 'a'.repeat(64);
const AT = 1_766_000_000;

/** The events per publish format (`default` without formats), or why the coordinator refused */
function eventsOf(manifest: NostrPostManifest, values: FormData): Record<string, unknown> {
  const formats = manifest.publishFormats?.map((f) => f.id) ?? [];
  return Object.fromEntries(
    (formats.length > 0 ? formats : ['default']).map((format) => {
      const result = coordinateEvents(manifest, values, {
        pubkey: PUBKEY,
        createdAt: AT,
        dTag: 'test-d',
        ...(format === 'default' ? {} : { selectedFormatId: format }),
      });
      return [
        format,
        result.success
          ? result.data.events.map(({ kind, tags, content }) => ({ kind, tags, content }))
          : { refused: result.error.map((e) => `${e.field}: ${e.code}`) },
      ];
    })
  );
}

type Fixture = Record<string, { note?: string; values: FormData; events: Record<string, unknown> }>;

describe('manifests publish the same events in the new format (#698)', () => {
  const posts = sourcePosts();
  const fixture: Fixture = JSON.parse(readFileSync(FIXTURE, 'utf8'));

  it('covers the 24 manifests', () => {
    expect(Object.keys(posts).sort()).toEqual(Object.keys(fixture).sort());
  });

  for (const [id, post] of Object.entries(posts)) {
    it(`${id}: the same events`, () => {
      const recorded = fixture[id];
      if (!recorded) throw new Error(`No recorded events for ${id}`);
      expect(eventsOf(post, recorded.values)).toEqual(recorded.events);
    });
  }
});
