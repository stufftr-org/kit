import { extractPrefillFromEvent } from '@stufftr/posts';
import { describe, expect, it } from 'vitest';
import { loadForRender } from './load';
import { MANIFEST_LISTING } from './manifestListing';

describe('the manifest listing (Q40.5 on #560)', () => {
  it("reads a published manifest's name, description and version", async () => {
    const loaded = await loadForRender(MANIFEST_LISTING);
    expect(loaded.issues.filter((issue) => issue.severity === 'fatal')).toEqual([]);
    if (!loaded.post) throw new Error('no post');
    const manifest = {
      id: 'gigs',
      version: '1.2.0',
      metadata: { name: 'Gigs', description: 'Upcoming gigs' },
      body: [],
    };
    const event = {
      kind: 30078,
      pubkey: 'a'.repeat(64),
      created_at: 1,
      tags: [['d', 'stufftr:gigs']] as [string, ...string[]][],
      content: JSON.stringify(manifest),
    };
    expect(extractPrefillFromEvent(event, loaded.post)).toEqual({
      name: 'Gigs',
      description: 'Upcoming gigs',
      version: '1.2.0',
    });
  });
});
