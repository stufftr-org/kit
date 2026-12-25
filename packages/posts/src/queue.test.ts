// @vitest-environment happy-dom

import type { OutboxItem } from '@stufftr/local';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { buildPostEvents } from './postPublish';
import { signQueuedPost } from './queue';

const pubkey = 'a'.repeat(64);

/** An article whose title and d-tag come from its templates (Q20 on #698) */
const article: NostrPostManifest = {
  id: 'article',
  version: '1',
  titleTemplate: { pattern: '{name} (Review)', mode: 'raw' },
  fields: [
    {
      id: 'name',
      type: 'string',
      uiPlugin: 'text',
      mapTo: [{ kind: 30023, target: 'content' }],
    },
  ],
};

describe('a post queued to sign later (#691)', () => {
  it('gets the events publishing it at once would: its template’s d-tag and title', async () => {
    window.nostr = {
      getPublicKey: async () => pubkey,
      signEvent: async (event: object) => ({ ...event, pubkey, id: 'f'.repeat(64), sig: 's' }),
    } as typeof window.nostr;
    const formData = { name: 'Bitcoin' };
    const options = { pubkey, selectedFormatId: '' };
    const item = {
      id: 'q',
      pubkey,
      // Its relays, so nothing looks up the author's on the network
      draft: {
        manifest: article,
        formData,
        publish: { selectedFormatId: '' },
        relays: ['wss://r'],
      },
      uploads: [],
    } as unknown as OutboxItem;
    const signed = await signQueuedPost(item);
    const built = buildPostEvents(article, formData, options);
    if (!('bundle' in built)) throw new Error('not built');
    const tagsOf = (event: { tags: string[][] }) =>
      event.tags.filter(([name]) => name === 'd' || name === 'title');
    const event = (signed[0] as { event?: { tags: string[][] } }).event ?? signed[0];
    expect(tagsOf(event as never)).toEqual([
      ['d', 'bitcoin-review'],
      ['title', 'Bitcoin (Review)'],
    ]);
    expect(tagsOf(built.bundle.events[0] as never)).toEqual(tagsOf(event as never));
  });
});
