import type { Mock } from 'vitest';
import { describe, expect, it, vi } from 'vitest';
import type { NostrPostManifest, PostField } from './types';

vi.mock('./lookup', () => ({
  fetchManifestByATag: vi.fn(),
}));
vi.mock('@stufftr/signer', () => ({
  fetchEvents: vi.fn(),
  fetchEventsFromRelay: vi.fn(),
}));

import { fetchManifestByATag } from './lookup';
import { getManifest, registerManifest, resolveManifestRef } from './registered';

const manifest = (id: string): NostrPostManifest => ({ id, version: '1.0.0', fields: [] });

describe('entity manifest references', () => {
  it('resolves registered ids and inline manifests', async () => {
    registerManifest(manifest('registered-v1'));
    expect((await resolveManifestRef('registered-v1'))?.id).toBe('registered-v1');
    expect((await resolveManifestRef(manifest('inline-v1')))?.id).toBe('inline-v1');
  });

  it('fetches a published manifest by address once and remembers it', async () => {
    const address = '30078:pk:nostr-post:custom-entity-v1';
    (fetchManifestByATag as Mock).mockResolvedValue({ manifest: manifest('custom-entity-v1') });
    const [a, b] = await Promise.all([resolveManifestRef(address), resolveManifestRef(address)]);
    expect(a?.id).toBe('custom-entity-v1');
    expect(b).toBe(a);
    expect(fetchManifestByATag).toHaveBeenCalledTimes(1);
    expect(getManifest(address)?.id).toBe('custom-entity-v1');
  });

  it('is undefined for an unknown id', async () => {
    expect(await resolveManifestRef('unknown-v1')).toBeUndefined();
  });

  it('merges a registered parent named in extends', async () => {
    const field = (id: string): PostField => ({
      id,
      type: 'string',
      uiPlugin: 'text',
      mapTo: [{ kind: 30818, target: 'table' }],
    });
    registerManifest({ ...manifest('base-v1'), fields: [field('style')] });
    registerManifest({
      ...manifest('child-v1'),
      extends: 'base-v1',
      fields: [field('name')],
    });
    const resolved = getManifest('child-v1');
    expect(resolved?.fields.map((f) => f.id).sort()).toEqual(['name', 'style']);
    expect(resolved?.extends).toBeUndefined();
    expect(getManifest('child-v1')).toBe(resolved);
  });

  it('looks up an unregistered parent on relays, and works without it when missing', async () => {
    const field = (id: string): PostField => ({
      id,
      type: 'string',
      uiPlugin: 'text',
      mapTo: [{ kind: 30818, target: 'table' }],
    });
    (fetchManifestByATag as Mock).mockReset();
    (fetchManifestByATag as Mock).mockImplementation(async (ref: string) =>
      ref === 'remote-base-v1'
        ? { manifest: { ...manifest('remote-base-v1'), fields: [field('style')] } }
        : undefined
    );
    registerManifest({
      ...manifest('remote-child-v1'),
      extends: 'remote-base-v1',
      fields: [field('name')],
    });
    expect(getManifest('remote-child-v1')).toBeUndefined();
    const resolved = await resolveManifestRef('remote-child-v1');
    expect(resolved?.fields.map((f) => f.id).sort()).toEqual(['name', 'style']);

    registerManifest({
      ...manifest('orphan-v1'),
      extends: 'missing-v1',
      fields: [field('name')],
    });
    expect((await resolveManifestRef('orphan-v1'))?.fields.map((f) => f.id)).toEqual(['name']);
  });
});
