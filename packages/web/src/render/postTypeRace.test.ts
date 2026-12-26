// @vitest-environment happy-dom

import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it, vi } from 'vitest';
import './postElement';
import type { StrPost } from './postElement';

// The kind 1 post type's chunk comes in after the manifest is bound, as it may on a page that
// loads the split build (#872)
vi.mock('@stufftr/manifest/kindPostTypes', async (original) => {
  await new Promise((resolve) => setTimeout(resolve, 50));
  return original();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('a post given .manifest and mode together (#872)', () => {
  it('draws the manifest, not the kind 1 note found before it was bound', async () => {
    const el = document.createElement('str-post') as StrPost;
    Object.assign(el, { manifest: reviewManifest, mode: 'compose' });
    document.body.append(el);
    await wait(300);
    expect(el.postType).toMatch(/^str-post-manifest-/);
    expect(el._loadedType).toBe(el.postType);
    expect(Object.keys(el._type?.spec.elements ?? {})).toContain('rating');
    el.remove();
  });
});
