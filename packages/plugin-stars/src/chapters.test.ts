import type { PostField } from '@stufftr/plugins/types';
import { describe, expect, it } from 'vitest';
import {
  chapterActions,
  chapterAverage,
  chapterRatingsPlugin,
  pointsInText,
  readChapters,
} from './chapters';

const chapters = [
  { value: 'color', label: 'Barva', max: 10 },
  { value: 'aroma', label: 'Aroma', max: 20 },
  { value: 'overall', label: 'Celkový dojem', max: 10 },
];
const field: PostField = {
  id: 'ratings',
  type: 'object',
  uiPlugin: 'chapter-ratings',
  attachTo: 'text',
  input: { chapters },
  mapTo: [{ kind: 34259, target: 'tag', tagName: 'rating' }],
};
const text = `## Barva
10/10
Olivová.

## Aroma
8,5 / 20
V roce 1/2 lahve.

## Celkový  DOJEM ##
6/10`;
const values = { color: 10, aroma: 8.5, overall: 6 };

const problems = (written: string) =>
  readChapters(written, chapters).read.map(({ problem }) => problem);

describe('the points in a text', () => {
  it('are the first line under each heading that is only points', () => {
    expect(pointsInText(text, chapters)).toEqual(values);
    expect(readChapters(text, chapters).unknown).toEqual([]);
    expect(pointsInText('## Barva\r\n9/10\\\r\nOlivová', chapters)).toEqual({ color: 9 });
  });

  it('say why a chapter has none', () => {
    expect(problems('## Barva\n/10\n## Aroma\n21/20')).toEqual([
      'noPoints',
      'outOfRange',
      'missing',
    ]);
    // Of another full score, or 0, which other apps read as no rating
    expect(problems('## Barva\n9/20\n## Aroma\n0/20\n## Celkový dojem\nmluví se o 6/10')).toEqual([
      'outOfRange',
      'outOfRange',
      'noPoints',
    ]);
    expect(pointsInText('## Barva\n/10', chapters)).toBeUndefined();
  });

  it('under an unknown heading count for no chapter', () => {
    const read = readChapters('## Barva\n## Colour\n9/10', chapters);
    expect(read.read[0]).toMatchObject({ problem: 'noPoints' });
    expect(read.unknown).toEqual(['Colour']);
  });

  it('count once where a heading is there twice', () => {
    const [color] = readChapters('## Barva\n\n## Barva\n9/10\n## Barva\n2/10', chapters).read;
    expect(color).toMatchObject({ points: 9, problem: 'twice' });
  });

  it('replace those the field had: a chapter without points loses its rating', () => {
    const [extract] = chapterActions;
    const run = (written: string) =>
      extract.run({ field, from: 'text', formData: { text: written, ratings: values } });
    expect(run('## Aroma\n20/20')).toEqual({ ratings: { aroma: 20 } });
    expect(run('Nic')).toEqual({ ratings: undefined });
  });
});

describe('the ratings of the chapters', () => {
  const tags = chapterRatingsPlugin.extraTags?.(values, field) ?? [];

  it('are fractions named by the chapters’ values, after their average', () => {
    expect(chapterAverage(values, field)).toBeCloseTo((1 + 0.425 + 0.6) / 3);
    expect(tags).toEqual([
      ['rating', '0.675', 'average'],
      ['rating', '1.000', 'color'],
      ['rating', '0.425', 'aroma'],
      ['rating', '0.600', 'overall'],
    ]);
    expect(chapterRatingsPlugin.extraTags?.({}, field)).toEqual([]);
  });

  it('are read back by name, without the main one and other apps’ categories', () => {
    const read = chapterRatingsPlugin.resolveFromTags;
    expect(read?.([['rating', '0.800'], ['rating', '0.9', 'drinks'], ...tags], field)).toEqual(
      values
    );
    expect(read?.([['rating', '0.800']], field)).toBeNull();
  });

  it('come back whole from three decimals', () => {
    const of30 = { ...field, input: { chapters: [{ value: 'aroma', label: 'Aroma', max: 30 }] } };
    for (const aroma of [1, 7, 17, 22.5, 29]) {
      const written = chapterRatingsPlugin.extraTags?.({ aroma }, of30) ?? [];
      expect(chapterRatingsPlugin.resolveFromTags?.(written, of30)).toEqual({ aroma });
    }
  });
});
