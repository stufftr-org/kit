import type { Mock } from 'vitest';
import { describe, expect, it, vi } from 'vitest';
import type { Envelope } from './envelope';
import type { NostrPostManifest } from './types';

vi.mock('./lookup', () => ({
  fetchManifestByATag: vi.fn(),
  fetchParentEnvelope: vi.fn(),
}));
vi.mock('@stufftr/signer', () => ({
  fetchEvents: vi.fn(),
  fetchEventsFromRelay: vi.fn(),
}));

import { fetchManifestByATag, fetchParentEnvelope } from './lookup';
import { getManifest, registerManifest, resolveManifestRef } from './registered';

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
    const address = '30078:pk:stufftr:custom-entity-v1';
    (fetchManifestByATag as Mock).mockResolvedValue({ manifest: post('custom-entity-v1') });
    const [a, b] = await Promise.all([resolveManifestRef(address), resolveManifestRef(address)]);
    expect(a?.id).toBe('custom-entity-v1');
    expect(b).toBe(a);
    expect(fetchManifestByATag).toHaveBeenCalledTimes(1);
    expect(getManifest(address)?.id).toBe('custom-entity-v1');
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
