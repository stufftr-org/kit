// @vitest-environment happy-dom
/** The lines of a preview (#801) */
import { expect, it } from 'vitest';
import { previewLines } from './postPreview';

const value = (id: string, long = false) => ({ id, text: id, long });

it('gives the title and long text a line each, short values one together', () => {
  const values = [
    value('venue'),
    value('stars'),
    value('date'),
    value('review', true),
    value('tags'),
  ];
  expect(previewLines(values).map((line) => line.map(({ id }) => id))).toEqual([
    ['venue'],
    ['stars', 'date'],
    ['review'],
    ['tags'],
  ]);
});
