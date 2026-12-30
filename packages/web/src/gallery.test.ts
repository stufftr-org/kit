// @vitest-environment happy-dom
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';

const A = 'a'.repeat(64);
const PAGE = `30818:${A}:garage`;
const post = (id: string, created_at = 1): SignedEvent =>
  ({
    id,
    pubkey: A,
    kind: 1,
    created_at,
    content: id,
    tags: [['a', PAGE]],
    sig: '',
  }) as SignedEvent;
const page = post('page');

const fetchFeedEvents = vi.fn(async (_filters: unknown, _options: unknown) => ({
  events: [post('photo'), page],
  readRelays: undefined,
}));
const fetchEvents = vi.fn(async (_filters: unknown) => [
  { ...page, created_at: 0, id: 'old' },
  page,
]);

vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  fetchFeedEvents: (filters: unknown, options: unknown) => fetchFeedEvents(filters, options),
  fetchFeedInteractions: async () => ({ interactionEvents: [], profileMap: {} }),
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: (filters: unknown) => fetchEvents(filters),
}));

await import('./gallery');

const settle = async (el: HTMLElement) => {
  for (let i = 0; i < 6; i++) {
    await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('<str-post-gallery> (StrGallery, #696)', () => {
  it('shows the feed’s posts as a media gallery, the self post first and once', async () => {
    const el = document.createElement('str-post-gallery');
    Object.assign(el, { tagFilters: { '#a': [PAGE] }, self: PAGE, filterBar: true });
    document.body.append(el);
    await settle(el);
    expect([fetchFeedEvents.mock.calls[0]?.[0]].flat()[0]).toMatchObject({ '#a': [PAGE] });
    const gallery = el.shadowRoot?.querySelector('str-media-gallery') as HTMLElement & {
      items?: SignedEvent[];
    };
    expect(gallery.items?.map((item) => item.id)).toEqual(['page', 'photo']);
    // The feed's list code: its removable filters too (#700)
    expect(el.shadowRoot?.querySelector('str-list-filters')).not.toBeNull();
  });
});
