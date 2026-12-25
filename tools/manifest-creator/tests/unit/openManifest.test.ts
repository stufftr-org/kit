// @vitest-environment happy-dom
/**
 * Opening a published manifest from the list (#691): the editor gets its event, so its author
 * decides as for any manifest event (`bindManifestEvent`): someone else's is extended, the user's
 * own updated. An example opens as written.
 */
import type { Envelope } from '@stufftr/manifest/envelope';
import type { StrPost } from '@stufftr/web/post';
import { describe, expect, it, vi } from 'vitest';
import { openIn } from '../../components/ManifestComposer';
import { NEW_POST_TYPE } from '../../lib/examples';

const edited = vi.hoisted(() => [] as unknown[]);
vi.mock('@stufftr/web/manifest-editor', () => ({
  editManifest: async (_post: unknown, manifest: unknown) => {
    edited.push(manifest);
  },
}));

describe('opening a manifest in the editor (#691)', () => {
  it('by its event when it came from the list, as written otherwise', async () => {
    const post = {} as StrPost;
    const event = { id: 'e', pubkey: 'c'.repeat(64), kind: 30078, tags: [], content: '{}' };
    await openIn(post, NEW_POST_TYPE as Envelope, event as never);
    expect(post.event).toBe(event);
    expect(edited).toEqual([]);
    // Edit on the same one again: the editor starts over (review 6482859972)
    await openIn(post, NEW_POST_TYPE as Envelope, event as never);
    expect(post.event).toEqual(event);
    expect(post.event).not.toBe(event);
    await openIn(post, NEW_POST_TYPE as Envelope, undefined);
    expect(post.event).toBeUndefined();
    expect(edited).toEqual([NEW_POST_TYPE]);
  });
});
