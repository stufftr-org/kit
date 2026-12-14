import { describe, expect, it } from 'vitest';
import { aggregate, manifestRanges } from './aggregate';
import type { NostrPostManifest } from './types';

const rows = [
  { manifest: 'review', values: { rating: '5', style: 'ipa' } },
  { manifest: 'review', values: { rating: 4, style: 'stout' } },
  { manifest: 'review', values: { rating: '', style: 'ipa' } },
  { manifest: 'score', values: { score: 8 } },
];

describe('aggregate', () => {
  it('counts posts, and values of a field', () => {
    expect(
      aggregate(
        [
          { op: 'count', as: 'posts' },
          { op: 'count', field: 'rating', as: 'rated' },
          { op: 'distinct', field: 'style', as: 'styles' },
        ],
        rows
      )
    ).toEqual({ posts: 4, rated: 2, styles: 2 });
  });

  it('computes sum, mean, median, min and max, skipping values that are not numbers', () => {
    const ops = ['sum', 'mean', 'median', 'min', 'max'] as const;
    expect(
      aggregate(
        ops.map((op) => ({ op, field: 'rating', as: op })),
        rows
      )
    ).toEqual({
      sum: 9,
      mean: 4.5,
      median: 4.5,
      min: 4,
      max: 5,
    });
    expect(aggregate([{ op: 'mean', field: 'rating', as: 'm' }], [])).toEqual({ m: undefined });
  });

  it('groups by a field', () => {
    expect(
      aggregate([{ op: 'mean', field: 'rating', groupBy: 'style', as: 'byStyle' }], rows)
    ).toEqual({ byStyle: { ipa: 5, stout: 4 } });
  });

  it("normalizes fields of several manifests by their schema's range, weighted", () => {
    const manifests = [
      {
        id: 'review',
        version: '1',
        fields: [
          {
            id: 'rating',
            type: 'number',
            uiPlugin: 'stars',
            input: { value: { schema: { minimum: 1, maximum: 5 } } },
            mapTo: [],
          },
        ],
      },
      {
        id: 'score',
        version: '1',
        fields: [
          {
            id: 'score',
            type: 'number',
            uiPlugin: 'number',
            input: { value: { schema: { minimum: 0, maximum: 10 } } },
            mapTo: [],
          },
        ],
      },
    ] as NostrPostManifest[];
    const result = aggregate(
      [
        {
          op: 'mean',
          normalize: true,
          fields: [
            { manifest: 'review', field: 'rating' },
            { manifest: 'score', field: 'score', weight: 2 },
          ],
          as: 'overall',
        },
      ],
      rows,
      { range: manifestRanges(manifests) }
    );
    // (1 + 0.75 + 2 × 0.8) / 4
    expect(result.overall).toBeCloseTo(0.8375);
  });

  it('evaluates formulas over earlier results and constants', () => {
    expect(
      aggregate(
        [
          { op: 'mean', field: 'rating', as: 'mean' },
          { formula: { '*': [{ var: 'mean' }, { var: 'constants.scale' }] }, as: 'scaled' },
        ],
        rows,
        { constants: { scale: 20 } }
      )
    ).toEqual({ mean: 4.5, scaled: 90 });
  });
});
