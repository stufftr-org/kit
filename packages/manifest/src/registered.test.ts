import type { Mock } from 'vitest';
import { describe, expect, it, vi } from 'vitest';
import type { Envelope } from './envelope';
import type { NostrPostManifest } from './types';

vi.mock('./lookup', () => ({
  fetchManifestByATag: vi.fn(),
  fetchParentEnvelope: vi.fn(),
}));
const hints = { allowed: true };
vi.mock('@stufftr/signer', () => ({
  DEFAULT_RELAYS: ['wss://default.example'],
  fetchEvents: vi.fn(),
  fetchEventsFromRelay: vi.fn(),
  allowedRelayHints: (urls: string[]) => (hints.allowed ? urls : []),
}));

import { fetchManifestByATag, fetchParentEnvelope } from './lookup';
import { drawnAs, getManifest, registerManifest, resolveManifestRef } from './registered';

const post = (id: string): NostrPostManifest => ({ id, version: '1.0.0', fields: [] });

const text = (label: string) => ({
  type: 'StrText',
  props: { label, type: 'string', mapTo: [{ kind: 30818, target: 'table' }] },
  children: [],
});

/** A post type with text fields; with `extends`, its children add to the parent's */
const envelope = (id: string, fields: string[], parent?: string): Envelope =>
  ({
    $schema: 'stufftr:manifest@0.1.0',
    id,
    version: '1.0.0',
    ...(parent ? { extends: parent } : {}),
    body: [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'post',
          elements: {
            post: {
              type: 'StrPost',
              props: {},
              children: parent ? ['...', ...fields] : fields,
            },
            ...Object.fromEntries(fields.map((f) => [f, text(f)])),
          },
        },
      },
    ],
  }) as Envelope;

const ids = (manifest?: NostrPostManifest) => manifest?.fields.map((f) => f.id);

describe('manifest references', () => {
  it('resolves registered ids and inline manifests, envelopes and posts', async () => {
    registerManifest(post('registered-v1'));
    registerManifest(envelope('registered-envelope-v1', ['name']));
    expect((await resolveManifestRef('registered-v1'))?.id).toBe('registered-v1');
    expect(ids(await resolveManifestRef('registered-envelope-v1'))).toEqual(['name']);
    expect((await resolveManifestRef(post('inline-v1')))?.id).toBe('inline-v1');
    expect(ids(getManifest(envelope('inline-envelope-v1', ['title'])))).toEqual(['title']);
  });

  it('fetches a published manifest by address once and remembers it', async () => {
    const address = `30078:${'c'.repeat(64)}:stufftr:custom-entity-v1`;
    (fetchManifestByATag as Mock).mockResolvedValue({
      manifest: post('custom-entity-v1'),
      pubkey: 'c'.repeat(64),
    });
    const [a, b] = await Promise.all([resolveManifestRef(address), resolveManifestRef(address)]);
    expect(a?.id).toBe('custom-entity-v1');
    expect(b).toBe(a);
    expect(fetchManifestByATag).toHaveBeenCalledTimes(1);
    expect(getManifest(address)?.id).toBe('custom-entity-v1');
  });

  it('keeps a manifest under an address only when it is that author’s (#783)', async () => {
    const address = `30078:${'c'.repeat(64)}:stufftr:someone-elses-v1`;
    (fetchManifestByATag as Mock).mockResolvedValue({
      manifest: post('someone-elses-v1'),
      pubkey: 'e'.repeat(64),
    });
    await resolveManifestRef(address);
    expect(getManifest(address)).toBeUndefined();
  });

  it('reads a published manifest’s naddr as its address (review 6471350205)', async () => {
    const { encodeNaddr } = await import('@stufftr/core/nostr/nip19');
    const pubkey = 'd'.repeat(64);
    (fetchManifestByATag as Mock).mockResolvedValue({ manifest: post('naddr-entity-v1') });
    const naddr = encodeNaddr(`30078:${pubkey}:stufftr:naddr-entity-v1`) ?? '';
    expect((await resolveManifestRef(naddr))?.id).toBe('naddr-entity-v1');
    expect(fetchManifestByATag).toHaveBeenLastCalledWith(
      `30078:${pubkey}:stufftr:naddr-entity-v1`,
      undefined
    );
  });

  it('reads an naddr’s public hints, none while the device asks, cached by address (review 6472229869)', async () => {
    const { encodeNaddr } = await import('@stufftr/core/nostr/nip19');
    const pubkey = 'c'.repeat(64);
    const address = (id: string) => `30078:${pubkey}:stufftr:${id}`;
    const mock = fetchManifestByATag as Mock;
    mock.mockImplementation(async (at: string) => ({
      manifest: post(at.split(':').pop() ?? ''),
      pubkey,
    }));
    const hinted = (id: string) =>
      encodeNaddr(address(id), ['wss://hint.example', 'ws://127.0.0.1:7777']) ?? '';
    await resolveManifestRef(hinted('hinted-v1'));
    expect(mock).toHaveBeenLastCalledWith(address('hinted-v1'), [
      'wss://default.example',
      'wss://hint.example',
    ]);
    // Read again by its plain address: from the cache
    mock.mockClear();
    expect((await resolveManifestRef(address('hinted-v1')))?.id).toBe('hinted-v1');
    expect(mock).not.toHaveBeenCalled();
    hints.allowed = false;
    try {
      await resolveManifestRef(hinted('asked-v1'));
      expect(mock).toHaveBeenLastCalledWith(address('asked-v1'), undefined);
    } finally {
      hints.allowed = true;
    }
  });

  it('draws only what has a body: an id or address, an inline envelope (review 6471350205)', () => {
    registerManifest(post('flat-v1'));
    registerManifest(envelope('drawn-v1', ['name']));
    const inline = envelope('inline-drawn-v1', ['name']);
    expect(drawnAs('flat-v1')).toBeUndefined();
    expect(drawnAs(post('inline-flat-v1'))).toBeUndefined();
    expect(drawnAs('drawn-v1')).toEqual({ postType: 'drawn-v1' });
    expect(drawnAs(inline)).toEqual({ manifest: inline });
    expect(drawnAs(`30078:${'c'.repeat(64)}:stufftr:x`)).toEqual({
      postType: `30078:${'c'.repeat(64)}:stufftr:x`,
    });
    expect(drawnAs('not-known-yet')).toEqual({ postType: 'not-known-yet' });
  });

  it('is undefined for an unknown id', async () => {
    expect(await resolveManifestRef('unknown-v1')).toBeUndefined();
  });

  it('merges a registered parent named in extends, at once', () => {
    registerManifest(envelope('base-v1', ['style']));
    registerManifest(envelope('child-v1', ['name'], 'base-v1'));
    const resolved = getManifest('child-v1');
    expect(ids(resolved)).toEqual(['style', 'name']);
    expect(getManifest('child-v1')).toBe(resolved);
  });

  it('looks up an unregistered parent on relays, and works without it when missing', async () => {
    (fetchParentEnvelope as Mock).mockImplementation(async (ref: string) =>
      ref === 'remote-base-v1' ? envelope('remote-base-v1', ['style']) : undefined
    );
    registerManifest(envelope('remote-child-v1', ['name'], 'remote-base-v1'));
    expect(getManifest('remote-child-v1')).toBeUndefined();
    expect(ids(await resolveManifestRef('remote-child-v1'))).toEqual(['style', 'name']);

    registerManifest(envelope('orphan-v1', ['name'], 'missing-v1'));
    expect(ids(await resolveManifestRef('orphan-v1'))).toEqual(['name']);
  });

  it('a parent registered later takes part', () => {
    registerManifest(envelope('late-child-v1', ['name'], 'late-base-v1'));
    expect(getManifest('late-child-v1')).toBeUndefined();
    registerManifest(envelope('late-base-v1', ['style']));
    expect(ids(getManifest('late-child-v1'))).toEqual(['style', 'name']);
  });
});
