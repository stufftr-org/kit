import { coordinateEvents } from '@stufftr/manifest/coordinator';
import type { PostField } from '@stufftr/manifest/types';
import { venuePlugin } from '@stufftr/plugin-venue';
import { expect, it } from 'vitest';
import { sourcePosts } from './manifestSources';

it('a venue review names its place in every format, "Only the review" too (#472)', () => {
  const post = sourcePosts()['venue-review-v1'];
  if (!post) throw new Error('no venue review');
  const venue = { geohash: 'u2fkbcpj', name: 'Garage', osmType: 'node', osmId: '7' };
  const isVenue = (field: PostField) => field.uiPlugin === 'venue';
  for (const format of post.publishFormats ?? []) {
    const result = coordinateEvents(
      post,
      { venue: [venue], rating: 4, review: 'Good' },
      {
        selectedFormatId: format.id,
        dTag: 'd',
        tagSerializer: (value, field) =>
          isVenue(field) ? venuePlugin.serializeValue?.(value, field) : undefined,
        extraTagsFn: (value, field) =>
          isVenue(field) ? venuePlugin.extraTags?.(value, field) : undefined,
      }
    );
    if (!result.success) throw new Error(JSON.stringify(result.error));
    for (const event of result.data.events) {
      expect(event.tags).toContainEqual(['i', 'osm:node:7']);
      expect(event.tags.some(([name]) => name === 'g')).toBe(true);
    }
  }
});
