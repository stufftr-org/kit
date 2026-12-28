import { describe, expect, it } from 'vitest';
import { readPlaceReview } from './placeReview';

const read = (json: unknown) => readPlaceReview(JSON.stringify(json));

describe('readPlaceReview', () => {
  it('reads scores, visit and text', () => {
    const review = read({
      version: 1,
      ratings: { quality: 8, value: 7, aspects: { food: 9 } },
      recommend: true,
      familiarity: 'medium',
      context: { visited_at: 1714320000, duration_minutes: 90, party_size: 2 },
      review: { text: ' Nice ', language: 'en' },
    });
    expect(review).toMatchObject({
      success: true,
      data: {
        quality: 8,
        value: 7,
        aspects: { food: 9 },
        recommend: true,
        familiarity: 'medium',
        visitedAt: 1714320000,
        durationMinutes: 90,
        partySize: 2,
        text: 'Nice',
        language: 'en',
      },
    });
  });

  it('leaves out what the draft doesn’t allow', () => {
    const review = read({
      version: 1,
      ratings: { quality: 1, value: 11, experience: 4.5, aspects: { Food: 3, food: 0, ok: 10 } },
      recommend: 'yes',
      familiarity: 'expert',
      context: { visited_at: 1e15, party_size: 0 },
      review: { text: 5 },
    });
    if (!review.success) throw review.error;
    const { aspects, quality, ...rest } = review.data;
    expect({ aspects, quality }).toEqual({ aspects: { ok: 10 }, quality: 1 });
    expect(Object.values(rest).every((value) => value === undefined)).toBe(true);
  });

  it('fails without a quality, for another version and for other content', () => {
    expect(read({ version: 1, ratings: {} }).success).toBe(false);
    expect(read({ version: 2, ratings: { quality: 5 } }).success).toBe(false);
    for (const content of ['', 'Great beer', 'null', '[]'])
      expect(readPlaceReview(content).success).toBe(false);
  });
});
