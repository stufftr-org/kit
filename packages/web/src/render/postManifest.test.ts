// @vitest-environment happy-dom

import { fetchManifestAt } from '@stufftr/render/byAddress';
import { describe, expect, it } from 'vitest';
import { bindManifest, manifestAddressOf, unbindManifest } from './postManifest';

const address = `30078:${'a'.repeat(64)}:stufftr:gigs`;
const manifest = { id: 'gigs', version: '1.0.0' };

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
});
