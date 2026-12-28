import { manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
import { describe, expect, it } from 'vitest';

const manifest = { $schema: 'stufftr:manifest@0.1.0', id: 'gigs', version: '1.0.0', body: [] };

describe('manifestOfEvent (Q40.2 on #560)', () => {
  it("reads a manifest's own event, and nothing else", () => {
    const event = { kind: 30078, tags: [['d', 'stufftr:gigs']], content: JSON.stringify(manifest) };
    expect(manifestOfEvent(event)).toEqual(manifest);
    // Another app's data, another kind, content that isn't JSON
    expect(manifestOfEvent({ ...event, tags: [['d', 'settings']] })).toBeUndefined();
    expect(manifestOfEvent({ ...event, kind: 1 })).toBeUndefined();
    expect(manifestOfEvent({ ...event, content: '{' })).toBeUndefined();
  });

  it("doesn't take a post kept as app data for a manifest (#751)", () => {
    const review = {
      kind: 30078,
      tags: [
        ['d', 'stufftr:venue-review-v1:0b5e'],
        ['l', 'venue-review-v1', 'stufftr'],
      ],
      content: JSON.stringify({ review: 'Good', ratings: { overall: 4 } }),
    };
    expect(manifestOfEvent(review)).toBeUndefined();
  });
});
