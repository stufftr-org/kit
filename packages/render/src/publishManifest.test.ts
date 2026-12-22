import type { Envelope } from '@stufftr/manifest/envelope';
import { describe, expect, it, vi } from 'vitest';

const sent = vi.hoisted(() => ({ relays: 1, events: [] as unknown[] }));
vi.mock('@stufftr/signer', () => ({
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
import { manifestEvent, manifestPublisher, publishManifest } from './publishManifest';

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
});
