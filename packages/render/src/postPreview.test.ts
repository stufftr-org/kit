/** What a list shows of a post in a small box (#801) */
import type { PostField } from '@stufftr/manifest/types';
import { registerField } from '@stufftr/plugins/fields';
import { expect, it } from 'vitest';
import { postPreview, previewIssues } from './postPreview';

registerField({ id: 'stars', type: 'number', formatValue: (value) => `${value} stars` });
const field = (id: string, uiPlugin: string, type = 'string'): PostField =>
  ({ id, type, uiPlugin, mapTo: [] }) as unknown as PostField;
const fields = [
  field('rating', 'stars', 'number'),
  field('review', 'textarea'),
  field('photos', 'media', 'string[]'),
  field('title', 'text'),
];
const values = {
  rating: 4,
  review: 'Come early, the garden is full by six and the band is loud.',
  photos: ['https://a.example/1.jpg', 'https://a.example/2.jpg'],
  title: '',
};
const texts = (preview: ReturnType<typeof postPreview>) => preview.values.map(({ text }) => text);

it("keeps the fields' order without `preview`, and leaves out empty ones", () => {
  const shown = postPreview({ fields }, values);
  expect(texts(shown)).toEqual(['4 stars', values.review]);
  expect(shown.values.map(({ long }) => long)).toEqual([false, true]);
  expect(shown.media).toEqual(values.photos);
});

it('shows only what `preview` names, in its order', () => {
  const shown = postPreview({ fields, preview: ['review', 'rating', 'nothing'] }, values);
  expect(texts(shown)).toEqual([values.review, '4 stars']);
  expect(shown.media).toEqual([]);
});

it("takes a note's pictures out of its text, and names nobody by a key", () => {
  const review = `Poster https://a.example/3.jpg for nostr:npub1${'q'.repeat(58)} on Friday`;
  const shown = postPreview({ fields }, { review });
  expect(texts(shown)).toEqual(['Poster for on Friday']);
  expect(shown.media).toEqual(['https://a.example/3.jpg']);
});

it('says which name in `preview` is no field', () => {
  expect(previewIssues({ fields, preview: ['rating', 'ratng'] })).toMatchObject([
    { code: 'preview-field', detail: expect.stringContaining('"ratng"') },
  ]);
  expect(previewIssues({ fields })).toEqual([]);
});
