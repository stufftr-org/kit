// @vitest-environment happy-dom
import type { StrConfirmDialog } from '@stufftr/ui/web/confirm-dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BookmarkList } from '../types';

const ME = 'a'.repeat(64);
const SET: BookmarkList = {
  address: `30003:${ME}:beers`,
  kind: 30003,
  pubkey: ME,
  dTag: 'beers',
  title: 'Beers',
  items: [],
  createdAt: 1,
  event: { kind: 30003, pubkey: ME, tags: [], content: '', created_at: 1 },
};

const deleteList = vi.fn(async () => ({ success: true as const, data: undefined }));

vi.mock('@stufftr/signer', () => ({
  hasNostrSigner: () => true,
  getPublicKey: async () => ME,
}));
vi.mock('../lists', () => ({
  deleteList,
  fetchLists: async () => [SET],
  fetchMyLists: async () => [SET],
  removeFromList: vi.fn(),
}));
vi.mock('../itemTitles', () => ({ fetchItemTitles: async () => new Map() }));

const { StrListView } = await import('./listView');

afterEach(() => {
  document.body.replaceChildren();
  deleteList.mockClear();
});

async function view() {
  const el = document.createElement('str-list-view') as InstanceType<typeof StrListView>;
  document.body.append(el);
  await vi.waitFor(() => expect(el._lists).toHaveLength(1));
  await el.updateComplete;
  const root = el.shadowRoot as ShadowRoot;
  const deleteButton = [...root.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === 'Delete list'
  ) as HTMLButtonElement;
  deleteButton.click();
  await el.updateComplete;
  const dialog = root.querySelector('str-confirm-dialog') as StrConfirmDialog;
  return { el, root, dialog };
}

describe('<str-list-view> deleting a list', () => {
  it('asks in a <str-confirm-dialog> first, and deletes on confirm', async () => {
    const { el, root, dialog } = await view();
    expect(dialog.open).toBe(true);
    expect(dialog.variant).toBe('danger');
    expect(dialog.message).toBe('Delete the list "Beers"?');
    expect(deleteList).not.toHaveBeenCalled();
    dialog.dispatchEvent(new CustomEvent('str-confirm'));
    await vi.waitFor(() => expect(deleteList).toHaveBeenCalledWith(SET, { relays: undefined }));
    await vi.waitFor(() => expect(el._lists).toEqual([]));
    await el.updateComplete;
    expect(root.querySelector('str-confirm-dialog')).toBeNull();
  });

  it('deletes nothing when cancelled', async () => {
    const { el, root, dialog } = await view();
    dialog.dispatchEvent(new CustomEvent('str-cancel'));
    await el.updateComplete;
    expect(root.querySelector('str-confirm-dialog')).toBeNull();
    expect(deleteList).not.toHaveBeenCalled();
    expect(el._lists).toHaveLength(1);
  });
});
