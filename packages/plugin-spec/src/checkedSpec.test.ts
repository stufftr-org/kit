import type { Envelope } from '@stufftr/manifest/envelope';
import { describe, expect, it, vi } from 'vitest';

const runs = vi.hoisted(() => ({ count: 0, fail: false }));
vi.mock('@stufftr/render/checkManifest', () => ({
  checkManifest: async (manifest: { id: string }) => {
    runs.count++;
    if (runs.fail) throw new Error('relay down');
    return { issues: [], id: manifest.id };
  },
}));

import { checkedSpec } from './core';

const manifest = (id: string) => ({ id, version: '1.0.0', body: [] }) as unknown as Envelope;

describe('checkedSpec keeps its checks (#705)', () => {
  it('keeps several, so spec fields on a page do not push each other out', async () => {
    await checkedSpec(manifest('a'));
    await checkedSpec(manifest('b'));
    await checkedSpec(manifest('a'));
    await checkedSpec(manifest('b'));
    expect(runs.count).toBe(2);
  });

  it('does not keep a check that failed', async () => {
    runs.count = 0;
    runs.fail = true;
    await expect(checkedSpec(manifest('c'))).rejects.toThrow('relay down');
    runs.fail = false;
    await checkedSpec(manifest('c'));
    expect(runs.count).toBe(2);
  });
});
