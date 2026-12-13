import { describe, expect, it } from 'vitest';
import { eventToManifest, manifestContent } from './nip78';
import type { NostrPostManifest } from './types';

describe('manifest format 2 (#651)', () => {
  const event = (content: unknown) => ({
    kind: 30078,
    content: JSON.stringify(content),
    tags: [['d', 'stufftr:m']],
    pubkey: 'pk',
    created_at: 1,
  });

  it("doesn't read a manifest without format 2, and keeps what the loader found", () => {
    expect(eventToManifest(event({ id: 'm', version: '1', fields: [] }))).toBeUndefined();
    const stored = eventToManifest(
      event({
        format: 2,
        id: 'm',
        version: '1',
        fields: [],
        rules: [{ id: 'r', check: { nope: [] } }],
      })
    );
    expect(stored?.issues).toEqual([expect.objectContaining({ code: 'rule', detail: 'nope' })]);
  });

  it('publishes format 2, without the rules collected from fields', () => {
    const manifest: NostrPostManifest = {
      id: 'm',
      version: '1',
      fields: [],
      rules: [
        { id: 'own', check: true },
        { id: 'fromField', check: true, field: 'x' },
      ],
    };
    expect(manifestContent(manifest)).toEqual({
      format: 2,
      id: 'm',
      version: '1',
      fields: [],
      rules: [{ id: 'own', check: true }],
    });
  });
});
