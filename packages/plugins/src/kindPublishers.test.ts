import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { publishByKind, publisherForKind, registerKindPublisher } from './kindPublishers';

const event = (kind: number): UnsignedNostrEvent => ({
  kind,
  created_at: 1,
  pubkey: 'p',
  content: '',
  tags: [],
});
const context = {
  post: { id: 'x', version: '1', fields: [] } as NostrPostManifest,
  values: {},
  pubkey: 'p',
};

describe('kind publishers (Q20 on #698)', () => {
  it('adjust the events of their kinds, add events, and leave other kinds alone', async () => {
    const off = registerKindPublisher({
      id: 'test',
      kinds: [30818],
      adjust: (e) => [{ ...e, content: 'page' }, event(1)],
    });
    const published = await publishByKind([event(30818), event(7)], context);
    expect(published.map((e) => [e.kind, e.content])).toEqual([
      [30818, 'page'],
      [1, ''],
      [7, ''],
    ]);
    off();
    expect(await publisherForKind(30818)).toBeUndefined();
  });

  it('load a stub’s module before adjusting', async () => {
    let loaded = false;
    const offs: Array<() => void> = [];
    offs.push(
      registerKindPublisher({
        id: 'lazy',
        kinds: [31923],
        load: async () => {
          loaded = true;
          offs.push(
            registerKindPublisher({
              id: 'lazy',
              kinds: [31923],
              adjust: (e) => [{ ...e, content: 'x' }],
            })
          );
        },
      })
    );
    const [published] = await publishByKind([event(31923)], context);
    expect(loaded).toBe(true);
    expect(published?.content).toBe('x');
    for (const off of offs) off();
  });
});
