import { describe, expect, it } from 'vitest';
import { allowedKind, kindIssues } from './kindPolicy';
import { canCompose, composeIssues, loadManifest } from './loader';
import type { NostrPostManifest } from './types';

const manifest = (kind: number, extra: Partial<NostrPostManifest['fields'][number]> = {}) =>
  ({
    id: 'm',
    version: '1',
    publishFormats: [{ id: 'default', label: 'Default', kinds: [kind], default: true }],
    fields: [
      {
        id: 'text',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind, target: 'content' }],
        ...extra,
      },
    ],
  }) as NostrPostManifest;

describe('kinds in normal mode (#598)', () => {
  it('allows notes, comments, media, highlights and addressable data', () => {
    for (const kind of [1, 1111, 20, 21, 22, 1063, 9802, 30023, 30024, 30078, 30818, 31922]) {
      expect(allowedKind(kind), String(kind)).toBe(true);
    }
  });

  it('blocks account, protocol, wallet and action kinds, and new kinds (allowlist)', () => {
    for (const kind of [0, 3, 5, 6, 7, 1984, 9734, 9735, 10002, 13194, 7374, 7375, 9321, 23194]) {
      expect(allowedKind(kind), String(kind)).toBe(false);
    }
  });

  it('blocks NIP-51 sets, the old Cashu wallet and NIP-29 group metadata, not 30008–30024', () => {
    for (const kind of [30000, 30002, 30003, 30007, 30015, 30030, 37375, 39000, 39009]) {
      expect(allowedKind(kind), String(kind)).toBe(false);
    }
    for (const kind of [30008, 30009, 30017, 30020, 30023, 30024, 39010]) {
      expect(allowedKind(kind), String(kind)).toBe(true);
    }
  });

  it('holds fixedTags to the same kinds, and lets them write no d', () => {
    const fixed = (kind: number, tag: string[]) =>
      kindIssues({ ...manifest(1), fixedTags: [{ kind, tag }] } as NostrPostManifest).map((i) => [
        i.code,
        i.path,
      ]);
    expect(fixed(34259, ['m', 'place'])).toEqual([]);
    expect(fixed(3, ['p', 'x'])).toEqual([['kind-restricted', '/fixedTags/0/kind']]);
    expect(fixed(34259, ['d', 'x'])).toEqual([['d-restricted', '/fixedTags/0/tag']]);
  });

  it('reports a restricted kind and a custom d on 30078; advanced mode lifts them', () => {
    expect(kindIssues(manifest(7)).map((i) => [i.code, i.path])).toEqual([
      ['kind-restricted', '/publishFormats/0/kinds/0'],
      ['kind-restricted', '/fields/0/mapTo/0/kind'],
    ]);
    const ownD = manifest(30078, { mapTo: [{ kind: 30078, target: 'tag', tagName: 'd' }] });
    expect(kindIssues(ownD).map((i) => i.code)).toEqual(['d-restricted']);
    expect(kindIssues(manifest(30078))).toEqual([]);

    const loaded = loadManifest(JSON.parse(JSON.stringify(ownD)));
    expect(canCompose(loaded)).toBe(false);
    expect(canCompose(loaded, { advanced: true })).toBe(true);
    const m = loaded.manifest as NostrPostManifest;
    expect(composeIssues(m, {}).map((i) => i.code)).toEqual(['d-restricted']);
    expect(composeIssues(m, { advanced: true })).toEqual([]);
  });
});
