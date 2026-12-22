import type { Envelope } from '@stufftr/manifest/envelope';
import { describe, expect, it, vi } from 'vitest';

const sent = vi.hoisted(() => ({ relays: 1, events: [] as unknown[], found: [] as unknown[] }));
vi.mock('@stufftr/signer', () => ({
  DEFAULT_RELAYS: ['wss://r'],
  fetchEvents: async () => sent.found,
  getPublicKey: async () => 'a'.repeat(64),
  signAndPublish: async (event: Record<string, unknown>) => {
    sent.events.push(event);
    return {
      signedEvent: { ...event, id: 'e', sig: 's', pubkey: 'a'.repeat(64) },
      publishResults: {
        success: sent.relays,
        results: sent.relays ? [] : [{ error: 'blocked' }],
      },
    };
  },
}));

import { manifestForm } from './manifestForm';
import {
  manifestEvent,
  manifestPublisher,
  manifestPublishTarget,
  publishManifest,
} from './publishManifest';

const page = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'gigs',
  version: '1.0.0',
  body: [
    {
      format: 'json-render@0.24',
      spec: { root: 'feed', elements: { feed: { type: 'StrFeed', props: {}, children: [] } } },
    },
  ],
} as unknown as Envelope;

describe('publishing a manifest (#560)', () => {
  it('records the components versions above 0.1 in its event', () => {
    const event = manifestEvent(page, 'a'.repeat(64), (type) =>
      type === 'StrFeed' ? '0.2' : '0.1'
    );
    expect(event.kind).toBe(30078);
    expect(JSON.parse(event.content).components).toEqual({ StrFeed: '0.2' });
  });

  it('publishes it and gives its address, or fails with the relays errors', async () => {
    const done = await publishManifest(page, { versionOf: () => '0.1' });
    expect(done.success && done.data.address).toBe(`30078:${'a'.repeat(64)}:stufftr:gigs`);
    sent.relays = 0;
    const refused = await publishManifest(page, { versionOf: () => '0.1' });
    expect(!refused.success && refused.error.message).toBe('blocked');
  });

  it("publishes the manifest form's values as the manifest, refusing a key's broken JSON", async () => {
    sent.relays = 1;
    const form = manifestForm(page);
    const publish = manifestPublisher(form, { versionOf: () => '0.1' });
    const done = await publish({ values: form.values });
    expect('events' in done && JSON.parse(done.events[0]?.content ?? '{}').id).toBe('gigs');
    const extendsId = form.nodes.find((node) => node.name === 'extends')?.id ?? '';
    const refused = await publish({ values: { ...form.values, [extendsId]: '{ broken' } });
    expect('refused' in refused && Object.keys(refused.refused.errors)).toEqual([extendsId]);
    // Its event, unsigned, for the post's "Event to publish" (Q40 on #560)
    const preview = publish.unsigned({ values: form.values });
    expect('events' in preview && preview.events[0]?.kind).toBe(30078);
  });

  it('checks the manifest itself before signing: an invalid one is refused at the body (#705)', async () => {
    sent.relays = 1;
    sent.events = [];
    // The field's check may still be running: the publisher doesn't rely on it
    const form = manifestForm({ ...page, id: undefined } as unknown as Envelope);
    const publish = manifestPublisher(form, { versionOf: () => '0.1' });
    const refused = await publish({ values: form.values });
    expect('refused' in refused && Object.keys(refused.refused.errors)).toEqual(['body']);
    expect(sent.events).toEqual([]);
  });

  it("says whether Publish replaces the user's post type with this id (Q40.6)", async () => {
    sent.found = [];
    expect(await manifestPublishTarget('gigs', 'a'.repeat(64))).toEqual({});
    const older = { kind: 30078, created_at: 1, content: '{"id":"gigs"}', tags: [] };
    const newer = { ...older, created_at: 2 };
    sent.found = [older, newer];
    expect((await manifestPublishTarget('gigs', 'a'.repeat(64))).replaces).toBe(newer);
    // An empty replacement (deleted the old way) replaces nothing
    sent.found = [{ ...older, created_at: 3, content: '' }];
    expect(await manifestPublishTarget('gigs', 'a'.repeat(64))).toEqual({});
  });
});
