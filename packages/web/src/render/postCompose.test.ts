// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import type { PublishRequest } from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/signer';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it, vi } from 'vitest';
import './postElement';
import type { StrPost } from './postElement';
import type { StrRender } from './renderElement';

const requests: PublishRequest[] = [];
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  publishPost: async (request: PublishRequest) => {
    requests.push(request);
    return { events: [], afterPublishErrors: [] };
  },
  signedInPubkey: async () => 'b'.repeat(64),
}));

const queuedWith: { sendAt?: number; space?: string }[] = [];
const drafts: {
  formData: unknown;
  draftId?: string;
  autoPublish?: boolean;
  dTag?: string;
  space?: string;
}[] = [];
vi.mock('../composerOutbox', async (original) => ({
  ...(await original<typeof import('../composerOutbox')>()),
  publishOrQueue: async (
    composer: { space?: string },
    _values: unknown,
    _pubkey: string,
    _publish: unknown,
    { sendAt }: { sendAt?: number } = {}
  ) => {
    queuedWith.push({ sendAt, space: composer.space });
    return {
      published: { events: [], afterPublishErrors: [] },
      queued: { id: 'item-1', sendAt },
    };
  },
  saveComposerDraft: async (draft: {
    formData: unknown;
    draftId?: string;
    autoPublish?: boolean;
    dTag?: string;
    space?: string;
  }) => {
    drafts.push(draft);
    return { id: 'draft-2' };
  },
  removeDraft: async () => undefined,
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
async function drawn(props: Partial<StrPost>) {
  const el = document.createElement('str-post');
  Object.assign(el, props);
  document.body.append(el);
  const inner = () =>
    (el.shadowRoot?.querySelector('str-render') as StrRender | null)?.shadowRoot?.querySelector(
      'str-post'
    ) as StrPost | null;
  // By time, not ticks: the first draw loads its parts, slower on a slow machine
  const until = Date.now() + 5000;
  const ready = () =>
    inner()?.shadowRoot?.querySelector('str-split-button, button.str-filled') ?? null;
  while (Date.now() < until && !ready()) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    await el.updateComplete;
  }
  return { el, render: el.shadowRoot?.querySelector('str-render') as StrRender, inner: inner() };
}

async function publish(inner: StrPost | null) {
  await inner?.updateComplete;
  // A plain button, or the send button's action when it has options (#721)
  const split = inner?.shadowRoot?.querySelector('str-split-button');
  if (split) split.dispatchEvent(new CustomEvent('str-press'));
  else inner?.shadowRoot?.querySelector<HTMLButtonElement>('button.str-filled')?.click();
  // Until it is published, or queued in the outbox (a timed post)
  const before = requests.length + queuedWith.length;
  await vi.waitFor(() => expect(requests.length + queuedWith.length).toBeGreaterThan(before), {
    timeout: 2000,
  });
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

  it('keeps the kind of an edited event when no format is given (#751)', async () => {
    const mapTo = [1, 30078].map((kind) => ({ kind, target: 'content' }));
    const props = {
      publishFormats: [
        { id: 'note', label: 'Note', kinds: [1], default: true },
        { id: 'both', label: 'Both', kinds: [1, 30078] },
        { id: 'data', label: 'App data', kinds: [30078] },
      ],
    };
    const elements = {
      post: { type: 'StrPost', props, children: ['text'] },
      text: { type: 'StrTextarea', props: { type: 'string', mapTo }, children: [] },
    };
    const unregister = registerManifestAt('kept-notes', {
      $schema: 'stufftr:manifest@0.1.0',
      id: 'kept-notes',
      version: '1.0.0',
      body: [{ format: 'json-render@0.24', spec: { root: 'post', elements } }],
    });
    requests.length = 0;
    // As such a post is published: its d tag starts like a manifest's
    const event: SignedEvent = {
      ...review,
      content: JSON.stringify({ text: 'Hello' }),
      tags: [
        ['d', 'stufftr:kept-notes:0b5e'],
        ['l', 'kept-notes', 'stufftr'],
      ],
    };
    const { el, inner } = await drawn({ mode: 'edit', event });
    await publish(inner);
    expect(requests[0]).toMatchObject({
      dTag: 'stufftr:kept-notes:0b5e',
      format: 'data',
      values: { text: 'Hello' },
    });
    el.remove();
    unregister();
  });

  it('publishes an addressable post under its d-tag', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    requests.length = 0;
    const { el, inner } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      dTag: 'stufftr-support',
      values: { rating: 3 },
    });
    await publish(inner);
    expect(requests[0]?.dTag).toBe('stufftr-support');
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

  it('offers “Publish at…” in the send button with schedule; a timed post waits in the outbox', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    queuedWith.length = 0;
    const { el, inner } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      schedule: true,
      values: { rating: 3 },
    });
    await vi.waitFor(() => expect(inner?.shadowRoot?.querySelector('[slot="menu"]')).toBeTruthy());
    // Not shown until “Publish at…” is chosen in the send button's ▾ (#721)
    const timeInput = () =>
      inner?.shadowRoot?.querySelector<HTMLInputElement>('input[type="datetime-local"]');
    expect(timeInput()).toBeNull();
    const option = [
      ...(inner?.shadowRoot?.querySelectorAll<HTMLButtonElement>('[slot="menu"]') ?? []),
    ].find((b) => b.textContent?.includes('Publish at'));
    option?.click();
    await inner?.updateComplete;
    expect(timeInput()).not.toBeNull();
    const at = Math.floor(Date.now() / 1000) + 3600;
    if (inner) inner.sendAt = at;
    await publish(inner);
    expect(queuedWith).toEqual([{ sendAt: at, space: '' }]);
    await vi.waitFor(() =>
      expect(inner?.shadowRoot?.querySelector('[role="status"]')?.textContent).toContain(
        'Saved to the outbox'
      )
    );
    el.remove();
    unregister();
  });

  it('a chosen time can be removed, and “Publish now” publishes now (#705)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, inner } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      schedule: true,
      values: { rating: 3 },
    });
    const root = () => inner?.shadowRoot;
    const option = (label: string) =>
      [...(root()?.querySelectorAll<HTMLButtonElement>('[slot="menu"]') ?? [])].find((b) =>
        b.textContent?.includes(label)
      );
    const label = () => root()?.querySelector('str-split-button')?.getAttribute('label');
    await vi.waitFor(() => expect(label()).toBe('Publish'));
    await vi.waitFor(() => expect(option('Publish at')).toBeTruthy());
    option('Publish at')?.click();
    // The button says that it doesn't publish now
    await vi.waitFor(() => expect(label()).toBe('Schedule'));
    root()?.querySelector<HTMLButtonElement>('.send-at button')?.click();
    await vi.waitFor(() => expect(root()?.querySelector('.send-at')).toBeNull());
    expect(inner?.sendAt).toBeUndefined();
    expect(label()).toBe('Publish');

    option('Publish at')?.click();
    await vi.waitFor(() => expect(label()).toBe('Schedule'));
    queuedWith.length = 0;
    option('Publish now')?.click();
    await vi.waitFor(() => expect(label()).toBe('Publish'));
    expect(inner?.sendAt).toBeUndefined();
    expect(queuedWith.filter((q) => (q as { sendAt?: number }).sendAt !== undefined)).toEqual([]);
    el.remove();
    unregister();
  });

  it('saves a draft with drafts, replacing the one it was opened from', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    drafts.length = 0;
    const { el, inner } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      drafts: true,
      draftId: 'draft-1',
      dTag: 'my-review',
      values: { rating: 2 },
    });
    const save = () =>
      [...(inner?.shadowRoot?.querySelectorAll('button') ?? [])].find(
        (b) => b.textContent?.trim() === 'Save draft'
      );
    await vi.waitFor(() => expect(save()).toBeTruthy());
    save()?.click();
    await vi.waitFor(() => expect(drafts).toHaveLength(1));
    expect(drafts[0]?.draftId).toBe('draft-1');
    expect(drafts[0]?.formData).toEqual({ rating: 2 });
    // An edit of an addressable post is published under its d-tag again (review on #705)
    expect(drafts[0]?.dTag).toBe('my-review');
    // Who is signed in is asked of the signer, as publishing does (#691: always "Sign in")
    expect(drafts[0]?.autoPublish).toBe(true);
    await vi.waitFor(() => expect(el.draftId).toBe('draft-2'));
    expect(drafts[0]?.space).toBeUndefined();
    el.remove();
    unregister();
  });

  it('saves a draft with where it goes, and reopens it there (#785)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    drafts.length = 0;
    const { el, inner } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      drafts: true,
      space: 'punks',
      values: { rating: 2 },
    });
    const button = (label: string) =>
      [...(inner?.shadowRoot?.querySelectorAll('button') ?? [])].find(
        (b) => b.textContent?.trim() === label
      );
    await vi.waitFor(() => expect(button('Save draft')).toBeTruthy());
    button('Save draft')?.click();
    await vi.waitFor(() => expect(drafts).toHaveLength(1));
    expect(drafts[0]?.space).toBe('punks');
    const menu = inner?.shadowRoot?.querySelector('str-post-menu') as
      | (HTMLElement & { composer?: { space?: string } })
      | null;
    if (menu?.composer) menu.composer.space = 'other';
    expect(inner?.space).toBe('other');
    el.remove();
    unregister();
  });

  it('offers “On Wi-Fi only” in ▾ with uploadLater: one setting with the photo field’s (#721)', async () => {
    const { prefersUploadLater, rememberUploadLater } = await import('@stufftr/local/browser');
    rememberUploadLater(false);
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, inner } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      uploadLater: true,
    });
    const wifi = () =>
      [...(inner?.shadowRoot?.querySelectorAll('[role="menuitemcheckbox"]') ?? [])].find((b) =>
        b.textContent?.includes('On Wi-Fi only')
      );
    await vi.waitFor(() => expect(wifi()).toBeTruthy());
    expect(wifi()?.getAttribute('aria-checked')).toBe('false');
    (wifi() as HTMLElement).click();
    expect(prefersUploadLater()).toBe(true);
    await inner?.updateComplete;
    expect(wifi()?.getAttribute('aria-checked')).toBe('true');
    // Changed elsewhere (the photo field's checkbox): the menu follows
    rememberUploadLater(false);
    await inner?.updateComplete;
    expect(wifi()?.getAttribute('aria-checked')).toBe('false');
    el.uploadLater = false;
    await el.updateComplete;
    await inner?.updateComplete;
    expect(wifi()).toBeUndefined();
    el.remove();
    unregister();
  });

  it('keeps what the author typed when the post redraws', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, render } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      values: { rating: 3 },
    });
    const runtime = (
      render as unknown as {
        _runtime: { set(p: string, v: unknown): void; state(): { post: { rating: unknown } } };
      }
    )._runtime;
    runtime.set('/post/rating', 5);
    el.schedule = !el.schedule;
    await el.updateComplete;
    await settle();
    expect(runtime.state().post.rating).toBe(5);
    el.remove();
    unregister();
  });

  it('has the composer’s ⋯ menu, whose items restart it with values (AI fill)', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const { el, render, inner } = await drawn({
      mode: 'compose',
      postType: 'venue-review-page',
      values: { rating: 3 },
    });
    await vi.waitFor(() =>
      expect(
        (inner?.shadowRoot?.querySelector('str-post-menu') as { composer?: unknown } | null)
          ?.composer
      ).toBeTruthy()
    );
    const menu = inner?.shadowRoot?.querySelector('str-post-menu') as
      | (HTMLElement & {
          composer?: {
            manifest?: { id?: string };
            manifestRef?: string;
            restart(values: Record<string, unknown>): void;
          };
        })
      | null;
    expect(menu?.composer?.manifestRef).toBe('venue-review-page');
    expect(menu?.composer?.manifest?.id).toBe('venue-review');
    menu?.composer?.restart({ rating: 1 });
    const runtime = (render as unknown as { _runtime: { state(): { post: unknown } } })._runtime;
    expect(runtime.state().post).toEqual({ rating: 1 });
    el.remove();
    unregister();
  });
});
