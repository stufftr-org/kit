// @vitest-environment happy-dom
/** Delete in a post's "⋯" menu, for the reader's own post (Q40.4 on #560) */

import { getPublicKey, type SignedEvent } from '@stufftr/signer';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import './postMenu';
import type { NostrPostMenu, PostDeletedDetail } from './postMenu';

const deletePost = vi.fn();
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  deletePost: (...args: unknown[]) => deletePost(...args),
}));

const me = 'a'.repeat(64);
const post = (pubkey: string): SignedEvent => ({
  id: '1'.padStart(64, '0'),
  pubkey,
  sig: 's',
  kind: 1,
  created_at: 10,
  content: 'hi',
  tags: [],
});

beforeAll(async () => {
  // The signed-in user, as the signer reports it
  Object.assign(window, { nostr: { getPublicKey: async () => me } });
  await getPublicKey();
});
afterEach(() => {
  document.body.replaceChildren();
  deletePost.mockReset();
});

async function menu(event: SignedEvent): Promise<NostrPostMenu> {
  const element = document.createElement('str-post-menu');
  element.event = event;
  document.body.append(element);
  await element.updateComplete;
  element._onOpen();
  await element.updateComplete;
  return element;
}

const deleteItem = (element: NostrPostMenu) =>
  element.shadowRoot?.querySelector<HTMLButtonElement>('[part="delete"]');

describe('Delete in the post menu (Q40.4 on #560)', () => {
  it("offers Delete only on the reader's own post", async () => {
    expect(deleteItem(await menu(post(me)))).toBeTruthy();
    expect(deleteItem(await menu(post('b'.repeat(64))))).toBeFalsy();
  });

  it('asks first, then publishes the deletion and says so', async () => {
    const deletion = { ...post(me), id: '2'.padStart(64, '0'), kind: 5 };
    deletePost.mockResolvedValue({ success: true, data: deletion });
    const element = await menu(post(me));
    const deleted: PostDeletedDetail[] = [];
    document.addEventListener('str-post-deleted', (e) =>
      deleted.push((e as CustomEvent<PostDeletedDetail>).detail)
    );
    deleteItem(element)?.click();
    await element.updateComplete;
    const dialog = element.shadowRoot?.querySelector('str-confirm-dialog') as HTMLElement & {
      open: boolean;
    };
    expect(dialog.open).toBe(true);
    expect(deletePost).not.toHaveBeenCalled();
    dialog.dispatchEvent(new CustomEvent('str-confirm'));
    await vi.waitFor(() => expect(deleted).toHaveLength(1));
    expect(deletePost).toHaveBeenCalledWith(post(me), undefined);
    expect(deleted[0]?.deletion).toEqual(deletion);
    await element.updateComplete;
    expect(dialog.open).toBe(false);
  });

  it('keeps the question open with the reason when it fails', async () => {
    deletePost.mockResolvedValue({ success: false, error: new Error('No relay accepted it') });
    const element = await menu(post(me));
    deleteItem(element)?.click();
    await element.updateComplete;
    const dialog = element.shadowRoot?.querySelector('str-confirm-dialog') as HTMLElement & {
      open: boolean;
      message: string;
    };
    dialog.dispatchEvent(new CustomEvent('str-confirm'));
    await vi.waitFor(() => expect(dialog.message).toContain('No relay accepted it'));
    expect(dialog.open).toBe(true);
  });
});

describe('the unsigned events in a composer’s menu (#705 review)', () => {
  it('are built only when the dialog opens, and anew each time', async () => {
    const unsigned = vi.fn(() => ({ events: [{ kind: 1, tags: [], content: 'x' }] }));
    const element = document.createElement('str-post-menu');
    element.composer = { unsigned };
    document.body.append(element);
    await element.updateComplete;
    element.requestUpdate();
    await element.updateComplete;
    expect(unsigned).not.toHaveBeenCalled();
    await element._showRaw();
    expect(unsigned).toHaveBeenCalledTimes(1);
    element.shadowRoot?.querySelector('str-dialog.raw-dialog')?.dispatchEvent(new Event('close'));
    await element.updateComplete;
    await element._showRaw();
    expect(unsigned).toHaveBeenCalledTimes(2);
  });
});
