// @vitest-environment happy-dom
import type { Envelope } from '@stufftr/manifest/envelope';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: vi.fn(async () => []),
}));

import type { NostrPostAddress } from './addressView';
import './addressView';
// Loaded up front: a post loads it on first use, which must not come after the test
import './render/renderElement';

const PUBKEY = 'a'.repeat(64);
const ENVELOPE = { id: 'gig-v1', fields: [], body: [] } as unknown as Envelope;
const event = (tags: SignedEvent['tags']): SignedEvent => ({
  id: 'e'.repeat(64),
  pubkey: PUBKEY,
  sig: 's',
  kind: 30402,
  created_at: 1,
  content: '',
  tags: [['d', 'x'], ...tags],
});

const placed = async (props: Partial<NostrPostAddress>) => {
  const element = document.createElement('str-post-address') as NostrPostAddress;
  Object.assign(element, { address: `30402:${PUBKEY}:x`, ...props });
  document.body.append(element);
  await element.updateComplete;
  return element;
};

describe('<str-post-address> post types (review 6472229869)', () => {
  it('passes postType and an envelope the event names to its post', async () => {
    const element = await placed({ postType: '30078:b:stufftr:gig', envelope: ENVELOPE });
    element._event = event([['l', 'gig-v1', 'stufftr']]);
    await element.updateComplete;
    const post = element.shadowRoot?.querySelector('str-post') as
      | (HTMLElement & { postType?: string; manifest?: unknown })
      | null;
    expect(post?.postType).toBe('30078:b:stufftr:gig');
    element.postType = undefined;
    await element.updateComplete;
    expect(post?.manifest).toBe(ENVELOPE);
    element.remove();
  });

  it('passes them to the feed with its thread', async () => {
    const element = await placed({
      thread: true,
      postType: '30078:b:stufftr:gig',
      envelope: ENVELOPE,
    });
    const feed = element.shadowRoot?.querySelector('str-post-feed') as
      | (HTMLElement & { manifestRef?: string; envelope?: unknown })
      | null;
    expect(feed?.manifestRef).toBe('30078:b:stufftr:gig');
    expect(feed?.envelope).toBe(ENVELOPE);
    element.remove();
  });
});
