/** The manifests we publish (#1134): their events, and the addresses they name each other by */

import { encodeNpub } from '@stufftr/core/nostr/nip19';
import type { Envelope } from '@stufftr/manifest/envelope';
import { describe, expect, it } from 'vitest';
import { PUBLISHED, publishedEvents, withAddresses } from '../../publish/manifests';

const PUBKEY = 'a'.repeat(64);
const at = (id: string) => `30078:${PUBKEY}:stufftr:${id}`;

describe('the published manifests', () => {
  it('are events of kind 30078 under their ids, which the kit draws', async () => {
    const events = await publishedEvents(PUBKEY);
    expect(Object.keys(events)).toEqual(PUBLISHED.map(({ id }) => id));
    for (const [id, { kind, tags }] of Object.entries(events)) {
      expect(kind).toBe(30078);
      expect(tags).toContainEqual(['d', `stufftr:${id}`]);
    }
  });

  it('are the same for an npub, and refuse anything else', async () => {
    const withoutTime = async (account: string) =>
      Object.values(await publishedEvents(account)).map(({ tags, content }) => [tags, content]);
    expect(await withoutTime(encodeNpub(PUBKEY) ?? '')).toEqual(await withoutTime(PUBKEY));
    await expect(publishedEvents('stufftr')).rejects.toThrow('no npub or hex');
  });

  it('name each other by the address they are published under, whoever published them before', () => {
    const manifest = {
      extends: 'kind1-standard-post',
      body: [
        {
          a: { postType: `30078:${'b'.repeat(64)}:stufftr:venue-entity-v1` },
          b: { postType: `30078:${'b'.repeat(64)}:stufftr:of-somebody-else` },
          c: { text: 'venue-entity-v1', manifests: ['venue-review-v1'] },
        },
      ],
    } as unknown as Envelope;
    expect(withAddresses(manifest, PUBKEY)).toEqual({
      extends: at('kind1-standard-post'),
      body: [
        {
          a: { postType: at('venue-entity-v1') },
          b: { postType: `30078:${'b'.repeat(64)}:stufftr:of-somebody-else` },
          c: { text: 'venue-entity-v1', manifests: ['venue-review-v1'] },
        },
      ],
    });
  });
});
