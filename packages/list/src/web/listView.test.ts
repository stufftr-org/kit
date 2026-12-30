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

const known: { pubkey?: string; listeners: Array<() => void> } = { listeners: [] };
const getPublicKey = vi.fn(async () => ME);
vi.mock('@stufftr/signer', () => ({
  hasNostrSigner: () => true,
  getPublicKey,
  knownPublicKey: () => known.pubkey,
  onKnownPublicKeyChange: (listener: () => void) => {
    known.listeners.push(listener);
    return () => {};
  },
}));
vi.mock('../lists', () => ({
  deleteList,
  fetchLists: vi.fn(async () => [SET]),
  fetchMyLists: async () => [SET],
  removeFromList: vi.fn(),
}));
vi.mock('../itemTitles', () => ({ fetchItemTitles: async () => new Map() }));

const { StrListView } = await import('./listView');
const { fetchLists } = await import('../lists');
const { encodeNaddr } = await import('@stufftr/core/nostr/nip19');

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

describe('<str-list-view> of someone’s list (#705 review)', () => {
  it('reads an naddr, never asks the signer, and shows only the latest answer', async () => {
    getPublicKey.mockClear();
    const el = document.createElement('str-list-view') as InstanceType<typeof StrListView>;
    el.address = encodeNaddr(SET.address) ?? '';
    document.body.append(el);
    await vi.waitFor(() => expect(el._lists).toHaveLength(1));
    expect(getPublicKey).not.toHaveBeenCalled();
    expect(vi.mocked(fetchLists).mock.calls.at(-1)?.[0]).toBe(ME);
    // An answer for the address before arrives after the new one's: not shown
    let answer: (lists: BookmarkList[]) => void = () => undefined;
    vi.mocked(fetchLists).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        })
    );
    el.address = `30003:${ME}:other`;
    await el.updateComplete;
    el.address = SET.address;
    await vi.waitFor(() => expect(el._lists).toHaveLength(1));
    answer([{ ...SET, address: `30003:${ME}:other` }]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(el._lists?.[0]?.address).toBe(SET.address);
  });
});

describe('<str-list-view> of the reader’s own list that isn’t made yet (#1057)', () => {
  it('shows it empty, to add to, once the reader is known; of somebody else’s nothing', async () => {
    vi.mocked(fetchLists).mockResolvedValue([]);
    const el = document.createElement('str-list-view') as InstanceType<typeof StrListView>;
    Object.assign(el, { address: `30000:${ME}:stufftr:zine-people`, label: 'Zine people' });
    document.body.append(el);
    await vi.waitFor(() => expect(el._lists).toEqual([]));

    known.pubkey = ME;
    for (const listener of known.listeners) listener();
    await vi.waitFor(() => expect(el._lists).toHaveLength(1));
    await el.updateComplete;
    const text = () => el.shadowRoot?.textContent ?? '';
    expect(text()).toContain('Zine people');
    expect(text()).toContain('Add');
    // Nothing to rename or delete yet
    expect(text()).not.toContain('Delete');

    el.address = `30000:${'b'.repeat(64)}:stufftr:zine-people`;
    await vi.waitFor(() => expect(el._lists).toEqual([]));
  });
});
