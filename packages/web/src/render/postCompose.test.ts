// @vitest-environment happy-dom
import { reviewManifest } from '@stufftr/manifest/formatExamples';
import type { PublishRequest } from '@stufftr/posts';
import { registerManifestAt } from '@stufftr/render/byAddress';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it, vi } from 'vitest';
import './postElement';
import type { StrPostForm } from './postElement';
import type { StrRender } from './renderElement';

const requests: PublishRequest[] = [];
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  publishPost: async (request: PublishRequest) => {
    requests.push(request);
    return { events: [], afterPublishErrors: [] };
  },
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const pk = 'b'.repeat(64);
const review: SignedEvent = {
  id: '1'.padStart(64, '0'),
  pubkey: pk,
  sig: 's',
  kind: 30078,
  created_at: 10,
  content: JSON.stringify({ rating: 4 }),
  tags: [
    ['d', 'review-1'],
    ['l', 'venue-review-page', 'stufftr'],
  ],
};

/** A StrPost drawn and its type's own StrPost (inside its <str-render>) */
async function drawn(props: Partial<StrPostForm>) {
  const el = document.createElement('str-post-form');
  Object.assign(el, props);
  document.body.append(el);
  const inner = () =>
    (el.shadowRoot?.querySelector('str-render') as StrRender | null)?.shadowRoot?.querySelector(
      'str-post-form'
    ) as StrPostForm | null;
  for (let i = 0; i < 80 && !inner(); i++) {
    await settle();
    await el.updateComplete;
  }
  return { el, render: el.shadowRoot?.querySelector('str-render') as StrRender, inner: inner() };
}

async function publish(inner: StrPostForm | null) {
  await inner?.updateComplete;
  inner?.shadowRoot?.querySelector<HTMLButtonElement>('button.str-filled')?.click();
  for (let i = 0; i < 10; i++) await settle();
}

describe('StrPost composing and editing (#698, Q14)', () => {
  it('edits an event with its post type, its values, and a new version of its address', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    requests.length = 0;
    const { el, render, inner } = await drawn({ mode: 'edit', event: review, format: 'nip78' });
    expect((render.state?.post as { rating?: unknown } | undefined)?.rating).toBe(4);
    await publish(inner);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ dTag: 'review-1', format: 'nip78' });
    expect(requests[0]?.values).toEqual({ rating: 4 });
    el.remove();
    unregister();
  });

  it('publishes a reply with the event replied to', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    requests.length = 0;
    const replyTo = { replyToEventId: review.id, replyToPubkey: pk, rootEventId: review.id };
    const { el, inner } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      replyTo,
      values: { rating: 3 },
    });
    await publish(inner);
    expect(requests[0]?.replyTo).toEqual(replyTo);
    expect(requests[0]?.dTag).toBeUndefined();
    el.remove();
    unregister();
  });
});
