// @vitest-environment happy-dom

import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { describe, expect, it } from 'vitest';
import { bindManifest, lastingPostType, manifestAddressOf, unbindManifest } from './postManifest';

const address = `30078:${'a'.repeat(64)}:stufftr:gigs`;
const manifest = { id: 'gigs', version: '1.0.0', body: [] };

describe("a post's .manifest (#705)", () => {
  it('leaves a published address to the published manifest, and links it', async () => {
    const post = Object.assign(document.createElement('div'), {
      postType: address as string | undefined,
    });
    await bindManifest(post, manifest);
    expect(post.postType).toMatch(/^str-post-manifest-/);
    expect(manifestAddressOf(post)).toBe(address);
    expect(await fetchManifestAt(post.postType ?? '')).toBe(manifest);
    // Another manifest: still the same published address
    const next = { ...manifest, version: '1.1.0' };
    await bindManifest(post, next);
    expect(manifestAddressOf(post)).toBe(address);
    expect(await fetchManifestAt(post.postType ?? '')).toBe(next);
  });

  it('takes its registration back when the post leaves', async () => {
    const post = Object.assign(document.createElement('div'), {
      postType: undefined as string | undefined,
    });
    await bindManifest(post, manifest);
    const ref = post.postType ?? '';
    expect(await fetchManifestAt(ref)).toBe(manifest);
    unbindManifest(post);
    expect(await fetchManifestAt(ref, [])).toBeUndefined();
  });

  it('gives drafts and embeds a ref that lasts: the address, never its own (#705 review)', async () => {
    const published = Object.assign(document.createElement('div'), {
      postType: address as string | undefined,
    });
    await bindManifest(published, manifest);
    expect(lastingPostType(published)).toBe(address);
    const inline = Object.assign(document.createElement('div'), {
      postType: undefined as string | undefined,
    });
    await bindManifest(inline, manifest);
    expect(inline.postType).toMatch(/^str-post-manifest-/);
    expect(lastingPostType(inline)).toBeUndefined();
    expect(lastingPostType({ postType: 'venue-review-page' })).toBe('venue-review-page');
  });
});
