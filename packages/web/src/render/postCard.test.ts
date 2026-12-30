// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import type { SignedEvent } from '@stufftr/signer';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it, vi } from 'vitest';
import { setComposerDefaults } from '../composerDefaults';
import './postElement';
// The thread's page, loaded up front: a load still running when the file ends lands after teardown
import '../addressView';
import type { StrPostCard } from './postCard';
import type { StrPost } from './postElement';
import type { StrRender } from './renderElement';

// The plain Publish button, without ▾'s options
setComposerDefaults({ drafts: false });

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
async function shown(props: Partial<StrPost>) {
  const el = document.createElement('str-post');
  Object.assign(el, { mode: 'view', ...props });
  document.body.append(el);
  // Its card with the post type drawn, or a note's page (thread): the first draw loads its
  // parts, slower on a busy machine
  await vi.waitFor(
    () => expect(el.shadowRoot?.querySelector('str-render, str-post-address')).toBeTruthy(),
    { timeout: 5000 }
  );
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
    await vi.waitFor(() => expect(Number(rating().post.rating)).toBe(2));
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

describe('an edit on the card shows at once, without a reload (#691 round 8)', () => {
  const published = (card: StrPostCard, events: SignedEvent[]) =>
    // As the card's inline <str-post> fires it, in test mode too
    card.shadowRoot?.firstElementChild?.dispatchEvent(
      new CustomEvent('str-post-published', {
        detail: { events, afterPublishErrors: [] },
        bubbles: true,
        composed: true,
      })
    );
  /** The card once `drawn` holds for it: the edit applied, or kept after a redraw */
  const redrawn = async (el: StrPost, drawn: (card: StrPostCard) => void) => {
    const card = () => el.shadowRoot?.querySelector('str-post-card') as StrPostCard;
    await vi.waitFor(() => drawn(card()));
    await card().updateComplete;
    return card();
  };
  const rating = (card: StrPostCard) =>
    Number(
      ((card.querySelector('str-render') as StrRender).state as { post: { rating: unknown } }).post
        .rating
    );

  it('the author’s update comment applies; someone else’s is a suggestion', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, card } = await shown({ event: review, interactionEvents: [] });
    published(card, [comment(pk, 3, 20)]);
    const mine = await redrawn(el, (c) => expect(rating(c)).toBe(3));
    const theirs = comment(other, 1, 30);
    published(mine, [theirs]);
    const after = await redrawn(el, (c) =>
      expect(c.interactionEvents?.map((e) => e.id)).toContain(theirs.id)
    );
    expect(rating(after)).toBe(3);
    // The app passing its replies again keeps them
    el.interactionEvents = [];
    await el.updateComplete;
    expect(rating(await redrawn(el, (c) => expect(rating(c)).toBe(3)))).toBe(3);
    el.remove();
    unregister();
  });

  it('a replaced addressable post is the one shown', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, card } = await shown({ event: review });
    const next: SignedEvent = {
      ...review,
      id: '2'.padStart(64, '0'),
      created_at: 50,
      content: JSON.stringify({ rating: 2 }),
    };
    published(card, [next]);
    const after = await redrawn(el, (c) => expect(c.event?.id).toBe(next.id));
    await vi.waitFor(() => expect(rating(after)).toBe(2));
    el.remove();
    unregister();
  });

  const next: SignedEvent = {
    ...review,
    id: '3'.padStart(64, '0'),
    created_at: 60,
    content: JSON.stringify({ rating: 1 }),
  };

  it('also when the app gives the versions and the one shown, among the others’ (review 6482859972)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const theirs = { ...review, id: '9'.padStart(64, '0'), pubkey: other };
    const { el, card } = await shown({ events: [theirs, review], shown: review });
    published(card, [next]);
    const after = await redrawn(el, (c) => expect(c.event?.id).toBe(next.id));
    await vi.waitFor(() => expect(rating(after)).toBe(1));
    const page = (el as unknown as { _page: { events: SignedEvent[] } })._page;
    expect(page.events.map((e) => e.id)).toEqual([theirs.id, next.id]);
    // What the app gave is its own; giving it again keeps the edit
    expect(el.shown).toBe(review);
    el.events = [theirs, review];
    await el.updateComplete;
    expect((await redrawn(el, (c) => expect(c.event?.id).toBe(next.id))).event?.id).toBe(next.id);
    el.remove();
    unregister();
  });

  it('keeps the page drawn meanwhile, and takes no linked event for a reply (review 6482859972)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, card } = await shown({ event: review, interactionEvents: [] });
    const linked: SignedEvent = { ...comment(pk, 4, 60), kind: 20, content: 'a photo' };
    published(card, [next, linked]);
    await el.updateComplete;
    // The same card, not "Loading…"
    expect(el.shadowRoot?.querySelector('str-post-card')).toBe(card);
    const after = await redrawn(el, (c) => expect(c.event?.id).toBe(next.id));
    expect(after.interactionEvents ?? []).toEqual([]);
    el.remove();
    unregister();
  });
});

describe('the thread’s post type (review 6482859972)', () => {
  const threadOf = async (props: Partial<StrPost>) => {
    const { el } = await shown({ event: review, thread: true, ...props });
    const thread = el.shadowRoot?.querySelector('str-post-address');
    const given = { postType: thread?.postType, envelope: thread?.envelope };
    el.remove();
    return given;
  };

  it('is the post’s: its address or id, or its manifest as written', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    expect(await threadOf({ postType: 'venue-review-page' })).toEqual({
      postType: 'venue-review-page',
      envelope: undefined,
    });
    // Never this page's own ref of the manifest
    expect(await threadOf({ manifest: reviewManifest })).toEqual({
      postType: undefined,
      envelope: reviewManifest,
    });
    unregister();
  });

  it('opens its editor for a plugin’s action, unless the app edits it itself (#509)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, card } = await shown({ event: review, editable: true });
    card.addEventListener('str-post-edit-request', (e) => e.preventDefault(), { once: true });
    expect(await card.openEditor()).toBe(false);
    expect(await card.openEditor()).toBe(true);
    expect(card.shadowRoot?.querySelector('.view-inline-composer str-post')).not.toBeNull();
    el.remove();
    unregister();
  });

  it('has Edit in its menu for every post, but where the app leaves it out (#944)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const editItem = async (card: StrPostCard) => {
      const menu = card.shadowRoot?.querySelector('str-post-menu');
      await menu?.updateComplete;
      return menu?.shadowRoot?.querySelector<HTMLButtonElement>('[part="edit"]');
    };
    const { el, card } = await shown({ event: review });
    (await editItem(card))?.click();
    await vi.waitFor(() =>
      expect(card.shadowRoot?.querySelector('.view-inline-composer str-post')).not.toBeNull()
    );
    el.remove();
    const without = await shown({ event: review, hideParts: ['edit'] });
    expect(await editItem(without.card)).toBeNull();
    without.el.remove();
    unregister();
  });

  it('has an Edit button only where its menu has none, and Close while editing (#1006)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const button = (card: StrPostCard) =>
      card.shadowRoot?.querySelector('.view-edit-button')?.textContent?.trim();
    const { el, card } = await shown({ event: review, editable: true });
    await vi.waitFor(() => expect(card.post).toBeDefined());
    await card.updateComplete;
    expect(button(card)).toBeUndefined();
    const into = vi.spyOn(Element.prototype, 'scrollIntoView');
    await card.openEditor();
    expect(button(card)).toBe('Close');
    await vi.waitFor(() => expect(into).toHaveBeenCalled());
    into.mockRestore();
    el.remove();
    const without = await shown({ event: review, editable: true, hideParts: ['menu'] });
    expect(button(without.card)).toBe('Edit');
    without.el.remove();
    unregister();
  });

  it('edits somebody else’s manifest as an extension of it, not by a comment (#944)', async () => {
    const event: SignedEvent = {
      ...review,
      kind: 30078,
      tags: [['d', 'stufftr:zine']],
      content: JSON.stringify({ ...(reviewManifest as object), id: 'zine' }),
    };
    const { el, card } = await shown({ event });
    await vi.waitFor(() => expect(card.post).toBeDefined());
    await card.openEditor();
    const form = card.shadowRoot?.querySelector('.view-inline-composer str-post') as StrPost;
    await vi.waitFor(() =>
      expect(form.jsonCodec?.toJson(form.values ?? {})).toMatchObject({
        extends: `30078:${event.pubkey}:stufftr:zine`,
      })
    );
    expect(form.messages).not.toMatchObject({ saveChanges: 'Suggest the changes' });
    el.remove();
  });

  it('edits with the post type it is shown with, and says what the button does (#509)', async () => {
    const unregister = registerManifestAt('app-type', reviewManifest);
    const note: SignedEvent = { ...review, tags: [['d', 'review-1']] };
    const { el, card } = await shown({ event: note, postType: 'app-type', editable: true });
    await card.openEditor();
    const form = card.shadowRoot?.querySelector('.view-inline-composer str-post') as StrPost;
    expect(form.postType).toBe('app-type');
    await vi.waitFor(() => {
      const inner = form.shadowRoot?.querySelector('str-render')?.shadowRoot;
      expect(inner?.querySelector('str-post')?.shadowRoot?.textContent).toContain(
        'Suggest the changes'
      );
    });
    el.remove();
    unregister();
  });
});
