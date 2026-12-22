// @vitest-environment happy-dom
/** Above Publish: a new post type, or a replacement of the user's (Q40.6 on #560) */

import { describe, expect, it, vi } from 'vitest';

const target = vi.hoisted(() => ({ replaces: undefined as unknown, asked: [] as string[] }));
vi.mock('@stufftr/render/publishManifest', async (original) => ({
  ...(await original<typeof import('@stufftr/render/publishManifest')>()),
  manifestPublishTarget: async (id: string) => {
    target.asked.push(id);
    return target.replaces ? { replaces: target.replaces } : {};
  },
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  knownPublicKey: () => 'a'.repeat(64),
}));

import { editManifest, type ManifestEditing } from './manifestEditor';

const change = (post: HTMLElement, values: Record<string, unknown>) =>
  post.dispatchEvent(new CustomEvent('str-state-change', { detail: { state: { post: values } } }));

describe('what Publish will do (Q40.6 on #560)', () => {
  it('says "new" or "replaces" by the id, asking once per id', async () => {
    const post = document.createElement('div') as HTMLElement & ManifestEditing;
    await editManifest(post, { id: 'gigs', metadata: { name: 'Gigs' } });
    await vi.waitFor(() => expect(post.publishNote).toBe('Publishes a new post type'));
    target.replaces = { content: JSON.stringify({ id: 'scene', metadata: { name: 'Scene' } }) };
    const values = { ...post.values };
    const idKey = Object.keys(values).find((key) => values[key] === 'gigs') ?? '';
    change(post, { ...values, [idKey]: 'scene' });
    await vi.waitFor(() => expect(post.publishNote).toBe('Replaces your post type “Scene”'));
    change(post, { ...values, [idKey]: 'scene' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(target.asked).toEqual(['gigs', 'scene']);
    // Published: asked again
    post.dispatchEvent(new CustomEvent('str-post-published', { detail: { events: [] } }));
    await vi.waitFor(() => expect(target.asked).toEqual(['gigs', 'scene', 'scene']));
  });
});

describe('editManifest asked twice (#705)', () => {
  it('sets the later manifest, whatever finishes first', async () => {
    const post = document.createElement('div') as HTMLElement & ManifestEditing;
    const first = editManifest(post, { id: 'first' });
    const second = editManifest(post, { id: 'second' });
    await Promise.all([second, first]);
    expect((post.jsonCodec?.toJson(post.values ?? {}) as { id?: string } | undefined)?.id).toBe(
      'second'
    );
  });

  it("stops when the post's event changed meanwhile", async () => {
    const post = document.createElement('div') as HTMLElement &
      ManifestEditing & { event?: unknown };
    post.event = { id: 'a' };
    const asked = editManifest(post, { id: 'gigs' });
    post.event = { id: 'b' };
    await asked;
    expect(post.values).toBeUndefined();
  });
});
