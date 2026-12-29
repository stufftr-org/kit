// @vitest-environment happy-dom
/** Above Publish: a new post type, or a replacement of the user's (Q40.6 on #560) */

import { describe, expect, it, vi } from 'vitest';

const target = vi.hoisted(() => ({
  me: 'a'.repeat(64) as string | undefined,
  replaces: undefined as unknown,
  unknown: false,
  asked: [] as string[],
}));
vi.mock('@stufftr/render/publishManifest', async (original) => ({
  ...(await original<typeof import('@stufftr/render/publishManifest')>()),
  manifestPublishTarget: async (id: string) => {
    target.asked.push(id);
    if (target.unknown) return { status: 'unknown' };
    return target.replaces ? { status: 'replaces', event: target.replaces } : { status: 'new' };
  },
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  knownPublicKey: () => target.me,
}));

import { KNOWN_PUBKEY_EVENT } from '@stufftr/signer';
import { bindManifestEvent, editManifest, type ManifestEditing } from './manifestEditor';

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

describe('what Publish will do, when it is already out or unknown (#701, #705)', () => {
  it('says so when exactly this manifest is published, and when relays could not be asked', async () => {
    const { manifestEvent } = await import('@stufftr/render/publishManifest');
    target.unknown = false;
    target.replaces = undefined;
    const post = document.createElement('div') as HTMLElement & ManifestEditing;
    await editManifest(post, { id: 'same', version: '1.0.0', metadata: { name: 'Same' } });
    await vi.waitFor(() => expect(post.publishNote).toBe('Publishes a new post type'));
    // Published as the editor writes it: Publish would change nothing
    const written = post.jsonCodec?.toJson(post.values ?? {});
    target.replaces = manifestEvent(written as never, 'a'.repeat(64));
    post.dispatchEvent(new CustomEvent('str-post-published', { detail: { events: [] } }));
    await vi.waitFor(() =>
      expect(post.publishNote).toBe(
        '“Same” is already published as it is: publishing again changes nothing'
      )
    );
    target.unknown = true;
    const other = document.createElement('div') as HTMLElement & ManifestEditing;
    await editManifest(other, { id: 'elsewhere' });
    await vi.waitFor(() =>
      expect(other.publishNote).toBe(
        'Couldn’t check whether you already have a post type with this id'
      )
    );
    target.unknown = false;
    target.replaces = undefined;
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

describe("someone else's manifest (#701)", () => {
  const theirs = {
    kind: 30078,
    pubkey: 'c'.repeat(64),
    tags: [['d', 'stufftr:gigs']],
    content: JSON.stringify({
      id: 'gigs',
      version: '1.0.0',
      metadata: { name: 'Gigs' },
      body: [{ format: 'json-render@0.24', spec: { root: 'p', elements: {} } }],
    }),
  };

  it('is written as the reader’s extension of it, and Publish says so', async () => {
    target.unknown = false;
    target.replaces = undefined;
    const post = document.createElement('div') as HTMLElement &
      ManifestEditing & { event?: typeof theirs; mode?: string };
    post.mode = 'edit';
    post.event = theirs;
    await bindManifestEvent(post);
    const written = post.jsonCodec?.toJson(post.values ?? {}) as Record<string, unknown>;
    expect(written).toMatchObject({ id: 'gigs', extends: `30078:${'c'.repeat(64)}:stufftr:gigs` });
    await vi.waitFor(() =>
      expect(post.publishNote).toBe(
        'Publishes your own post type that extends “Gigs”: your changes are kept as changes, and its author’s updates still reach it'
      )
    );
  });

  it('the reader’s own is edited as it is', async () => {
    const post = document.createElement('div') as HTMLElement &
      ManifestEditing & { event?: typeof theirs; mode?: string };
    post.mode = 'edit';
    post.event = { ...theirs, pubkey: 'a'.repeat(64) };
    await bindManifestEvent(post);
    const written = post.jsonCodec?.toJson(post.values ?? {}) as Record<string, unknown>;
    expect(written.extends).toBeUndefined();
    expect(written.version).toBe('1.0.0');
  });

  it('addresses the event by its d tag, whatever its content says (#705)', async () => {
    const post = document.createElement('div') as HTMLElement &
      ManifestEditing & { event?: typeof theirs; mode?: string };
    post.mode = 'edit';
    post.event = { ...theirs, tags: [['d', 'stufftr:gigs-2']] };
    await bindManifestEvent(post);
    const written = post.jsonCodec?.toJson(post.values ?? {}) as Record<string, unknown>;
    expect(written).toMatchObject({
      id: 'gigs-2',
      extends: `30078:${'c'.repeat(64)}:stufftr:gigs-2`,
    });
  });

  it('signed out, opens as an extension and binds again once the user signs in (#705)', async () => {
    target.me = undefined;
    try {
      const post = document.createElement('div') as HTMLElement &
        ManifestEditing & { event?: typeof theirs; mode?: string };
      post.mode = 'edit';
      post.event = theirs;
      await bindManifestEvent(post);
      const json = () => post.jsonCodec?.toJson(post.values ?? {}) as Record<string, unknown>;
      expect(json().extends).toBeDefined();
      // The author signs in: it's theirs, edited as it is
      target.me = 'c'.repeat(64);
      document.dispatchEvent(new CustomEvent(KNOWN_PUBKEY_EVENT, { detail: target.me }));
      await vi.waitFor(() => expect(json().extends).toBeUndefined());
      expect(json().version).toBe('1.0.0');
    } finally {
      target.me = 'a'.repeat(64);
    }
  });

  it('in a <str-post> that edited another manifest before, as an app opens one after another (#691)', async () => {
    await import('./postElement');
    await import('./renderElement');
    target.unknown = false;
    target.replaces = undefined;
    const post = document.createElement('str-post') as HTMLElement &
      ManifestEditing & { event?: unknown; mode?: string; updateComplete: Promise<unknown> };
    post.mode = 'edit';
    document.body.append(post);
    const idOf = () =>
      (post.jsonCodec?.toJson(post.values ?? {}) as { id?: string } | undefined)?.id;
    await editManifest(post, { id: 'example', metadata: { name: 'Example' } });
    await vi.waitFor(() => expect(post.publishNote).toBe('Publishes a new post type'));
    expect(idOf()).toBe('example');
    post.event = theirs;
    await vi.waitFor(() => expect(post.publishNote).toContain('extends “Gigs”'));
    expect(idOf()).toBe('gigs');
    post.event = undefined;
    await post.updateComplete;
    await editManifest(post, { id: 'example', metadata: { name: 'Example' } });
    await vi.waitFor(() => expect(post.publishNote).toBe('Publishes a new post type'));
    expect(idOf()).toBe('example');
    post.remove();
  });
});

describe('which manifest the editor edits (review 6482859972)', () => {
  it('is told once it opened: someone else’s as an extension of it, the user’s own as it is', async () => {
    target.me = 'a'.repeat(64);
    const author = 'f'.repeat(64);
    const event = {
      kind: 30078,
      pubkey: author,
      tags: [['d', 'stufftr:gigs']],
      content: JSON.stringify({
        id: 'gigs',
        version: '1.0.0',
        metadata: { name: 'Gigs' },
        body: [],
      }),
    };
    const opened = async (pubkey: string) => {
      const post = document.createElement('div') as HTMLElement & ManifestEditing;
      const told: Array<{ manifest: { id: string; extends?: unknown }; extending?: string }> = [];
      post.addEventListener('str-manifest-editing', (e) => {
        told.push((e as CustomEvent<(typeof told)[number]>).detail);
      });
      await bindManifestEvent(Object.assign(post, { event: { ...event, pubkey } }));
      return told;
    };
    const [theirs, ...more] = await opened(author);
    expect(more).toEqual([]);
    expect(theirs?.manifest.extends).toBe(`30078:${author}:stufftr:gigs`);
    expect(theirs?.extending).toBe('Gigs');
    const [mine] = await opened('a'.repeat(64));
    expect(mine?.manifest.extends).toBeUndefined();
    expect(mine?.extending).toBeUndefined();
  });
});
