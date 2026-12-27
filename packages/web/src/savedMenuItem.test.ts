// @vitest-environment happy-dom
/** "Save for me" in a post's "⋯" menu (#943) */
import { memorySettings } from '@stufftr/local';
import { openOwnSpace, savedPost } from '@stufftr/local/private';
import { type SignedEvent, setKnownPublicKey } from '@stufftr/signer';
import { afterEach, expect, it, vi } from 'vitest';
import './postMenu';
import './feed';

const post: SignedEvent = {
  id: '1'.repeat(64),
  pubkey: 'b'.repeat(64),
  sig: 's',
  kind: 1,
  created_at: 10,
  content: 'hi',
  tags: [],
};
const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  setKnownPublicKey(undefined);
});
const itemOf = async (set: object) => {
  const menu = document.createElement('str-post-menu');
  Object.assign(menu, set);
  document.body.append(menu);
  await menu.updateComplete;
  const items = [...(menu.shadowRoot?.querySelectorAll<HTMLElement>('.str-menu-item') ?? [])];
  return { menu, item: items.find((i) => i.textContent?.includes('Save for me')) };
};

it('is there for a post once the page has an own space, not in a composer', async () => {
  expect((await itemOf({ event: post })).item).toBeUndefined();
  stops.push(openOwnSpace(memorySettings()));
  expect((await itemOf({ event: post })).item).toBeTruthy();
  expect((await itemOf({ composer: {} })).item).toBeUndefined();
});

it('saves and removes, and a list of what is saved follows', async () => {
  setKnownPublicKey('a'.repeat(64));
  stops.push(openOwnSpace(memorySettings()));
  const feed = document.createElement('str-post-feed');
  Object.assign(feed, { kinds: [1], from: ['private'], commentsEnabled: false });
  feed.reactionsEnabled = false;
  document.body.append(feed);
  const shown = () => feed.shadowRoot?.querySelectorAll('str-post').length;
  const press = async () => {
    const { menu, item } = await itemOf({ event: post });
    item?.click();
    const button = () => menu.shadowRoot?.querySelector('str-saved-post')?.shadowRoot;
    await vi.waitFor(() => expect(button()?.querySelector('button')).toBeTruthy());
    await new Promise((resolve) => setTimeout(resolve, 20));
    button()?.querySelector('button')?.click();
  };
  await press();
  await vi.waitFor(async () => expect(await savedPost(post)).toEqual(post));
  await vi.waitFor(() => expect(shown()).toBe(1));
  await press();
  await vi.waitFor(async () => expect(await savedPost(post)).toBeUndefined());
  await vi.waitFor(() => expect(shown()).toBe(0));
});
