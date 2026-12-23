// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import type { SignedEvent } from '@stufftr/signer';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it, vi } from 'vitest';
import './postElement';
// The thread's page, loaded up front: a load still running when the file ends lands after teardown
import '../addressView';
import type { StrPostCard } from './postCard';
import type { StrPostForm } from './postElement';
import type { StrRender } from './renderElement';

vi.mock('../signer', async (original) => ({
  ...(await original<typeof import('../signer')>()),
  fetchProfile: async () => ({ name: 'Alena' }),
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const pk = 'b'.repeat(64);
const other = 'c'.repeat(64);

const review: SignedEvent = {
  id: '1'.padStart(64, '0'),
  pubkey: pk,
  sig: 's',
  kind: 30078,
  created_at: 10,
  content: JSON.stringify({ rating: 5 }),
  tags: [
    ['d', 'review-1'],
    ['l', 'venue-review-page', 'stufftr'],
  ],
};
const comment = (pubkey: string, rating: number, at: number): SignedEvent => ({
  id: `${pubkey.slice(0, 2)}${at}`.padStart(64, '0'),
  pubkey,
  sig: 's',
  kind: 1,
  created_at: at,
  content: `update:rating:${rating}`,
  tags: [['e', review.id]],
});

/** A post shown in view mode, once its page has loaded and is drawn */
async function shown(props: Partial<StrPostForm>) {
  const el = document.createElement('str-post-form');
  Object.assign(el, { mode: 'view', ...props });
  document.body.append(el);
  const loaded = () => (el as unknown as { _page?: unknown })._page !== undefined;
  for (let i = 0; i < 50 && !loaded(); i++) await settle();
  for (let i = 0; i < 4; i++) {
    await settle();
    await el.updateComplete;
  }
  const card = el.shadowRoot?.querySelector('str-post-card') as StrPostCard;
  await card?.updateComplete;
  const render = card?.querySelector('str-render') as StrRender;
  return { el, card, render };
}

describe('StrPost’s card in view mode (#698, Q14)', () => {
  it('draws an event inside its card: the author and time, the menu, its fields', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, card, render } = await shown({ event: review });
    expect(card.event).toBe(review);
    const header = card.shadowRoot?.querySelector('[part="header"]');
    expect(header?.querySelector('.view-author')?.textContent).toBe('Alena');
    expect(header?.querySelector('.view-timestamp')).not.toBeNull();
    // Only the items wrap; ⋯ is the header's own last child, in the corner (#691, round 7)
    expect(header?.lastElementChild?.localName).toBe('str-post-menu');
    expect(header?.querySelector('.view-header-items str-post-menu')).toBeNull();
    expect(render.state).toEqual({ post: { rating: 5 } });
    el.remove();
    unregister();
  });

  it('with thread, draws a note’s page by its id, with the view settings (#705 review)', async () => {
    const note: SignedEvent = { ...comment(pk, 1, 40), content: 'hello', tags: [] };
    const { el } = await shown({ event: note, thread: true, showTags: true });
    const page = el.shadowRoot?.querySelector('str-post-address') as
      | (HTMLElement & { address: string; showTags: boolean })
      | null;
    expect(page?.address).toBe(note.id);
    expect(page?.showTags).toBe(true);
    el.remove();
    for (let i = 0; i < 20; i++) await settle();
  });

  it('says the post was deleted once its author deleted it from the menu (Q40.4 on #560)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, card } = await shown({ event: review });
    const deleted = (event: unknown) =>
      card.shadowRoot
        ?.querySelector('str-post-menu')
        ?.dispatchEvent(
          new CustomEvent('str-post-deleted', { detail: { event }, bubbles: true, composed: true })
        );
    // A quoted post's card inside deleting its own post isn't this one (#705 review)
    deleted({ ...review, id: 'f'.repeat(64) });
    await card.updateComplete;
    expect(card._deleted).toBe(false);
    deleted(review);
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector('[part="card"]')).toBeNull();
    expect(card.shadowRoot?.querySelector('[part="deleted"]')?.textContent).toBe(
      'You deleted this post.'
    );
    // Another post in the same card: not deleted
    card.event = { ...review, id: 'e'.repeat(64) };
    await card.updateComplete;
    expect(card._deleted).toBe(false);
    el.remove();
    unregister();
  });

  it('shows the author’s update comments applied, others’ as suggestions until accepted', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const theirs = comment(other, 2, 30);
    const { el, card } = await shown({
      event: review,
      interactionEvents: [comment(pk, 4, 20), theirs],
    });
    const rating = () =>
      (card.querySelector('str-render') as StrRender).state as { post: { rating: unknown } };
    expect(Number(rating().post.rating)).toBe(4);
    expect(card.original).toBe(review);
    card._toggle(theirs.id);
    for (let i = 0; i < 3; i++) {
      await settle();
      await el.updateComplete;
    }
    expect(Number(rating().post.rating)).toBe(2);
    el.remove();
    unregister();
  });

  it('leaves out the parts hideParts names, the page’s list over the manifest’s (Q18)', async () => {
    const menu = (card: StrPostCard) =>
      card.shadowRoot?.querySelector('[part="header"] str-post-menu') ?? null;
    const author = (card: StrPostCard) =>
      card.shadowRoot?.querySelector('[part="header"] .view-author') ?? null;
    // The manifest's own list: no author
    const own = structuredClone(reviewManifest) as typeof reviewManifest & {
      body: { spec: { root: string; elements: Record<string, { props: object }> } }[];
    };
    const spec = own.body[0]?.spec;
    if (spec) Object.assign(spec.elements[spec.root]?.props ?? {}, { hideParts: ['author'] });
    const unregister = registerManifestAt('venue-review-page', own);
    const byManifest = await shown({ event: review });
    expect(author(byManifest.card)).toBeNull();
    expect(menu(byManifest.card)).not.toBeNull();
    byManifest.el.remove();
    // The page's list wins: the menu out, the author back
    const byPage = await shown({ event: review, hideParts: ['menu'] });
    expect(menu(byPage.card)).toBeNull();
    expect(author(byPage.card)).not.toBeNull();
    byPage.el.remove();
    unregister();
  });

  it('drops the whole frame with card, drawing only the post’s body', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, card } = await shown({ event: review, hideParts: ['card'] });
    expect(card).toBeNull();
    expect(el.shadowRoot?.querySelector('str-compose-linked str-render')).not.toBeNull();
    el.remove();
    unregister();
  });
});
