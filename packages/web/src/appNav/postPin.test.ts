// @vitest-environment happy-dom
/** Pinning a post to the menu (#963) */
import { actionsAt } from '@stufftr/plugins/actions';
import type { SignedEvent } from '@stufftr/signer';
import type { StrTree } from '@stufftr/ui/web/tree';
import { afterEach, expect, it, vi } from 'vitest';
import type { StrAppNav } from './appNav';
import { menuProperties } from './manifest';
import './appNav';
import type { StrPostPin } from './postPin';
import './postPin';

const author = 'b'.repeat(64);
const festival = `31923:${author}:fest`;
const end = Math.floor(Date.now() / 1000) + 3 * 24 * 3600;
const fetched = vi.hoisted(() => ({ events: [] as unknown[] }));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: async () => fetched.events,
}));

const event = (more: Partial<SignedEvent>): SignedEvent => ({
  id: 'c'.repeat(64),
  pubkey: author,
  sig: 'd'.repeat(128),
  created_at: 1,
  kind: 1111,
  content: 'Bands I want to see',
  tags: [] as SignedEvent['tags'],
  ...more,
});
const post = event({ tags: [['A', festival]] });

afterEach(() => {
  document.body.replaceChildren();
  fetched.events = [];
});

/** A menu whose values are kept as a manifest's state keeps them */
async function menu(input: Record<string, unknown>) {
  const nav = document.createElement('str-app-nav') as StrAppNav;
  const state: Record<string, unknown> = { chats: false, ...input };
  const set = (values: object) => Object.assign(nav, menuProperties(Object.assign(state, values)));
  for (const name of ['str-menu-pin', 'str-menu-select'])
    nav.addEventListener(name, (e) => set((e as CustomEvent).detail));
  set({});
  document.body.append(nav);
  await nav.updateComplete;
  const tree = () => nav.shadowRoot?.querySelector<StrTree>('str-tree');
  const lines = () => (tree()?.items ?? []).map(({ label }) => label);
  return { nav, state, tree, lines };
}

async function pinDialog() {
  const pin = document.createElement('str-post-pin') as StrPostPin;
  pin.event = post;
  document.body.append(pin);
  await pin.updateComplete;
  const press = async (part: string) => {
    pin.shadowRoot?.querySelector<HTMLButtonElement>(`[part=${part}]`)?.click();
    await pin.updateComplete;
  };
  return { pin, press };
}

const offered = () => actionsAt('event-menu').some(({ id }) => id === 'pin');

it('is offered only while a menu that opens posts is on the page', async () => {
  const { nav } = await menu({});
  expect(offered()).toBe(false);
  Object.assign(nav, menuProperties({ post: '' }));
  await nav.updateComplete;
  expect(offered()).toBe(true);
  nav.remove();
  expect(offered()).toBe(false);
});

it('pins a post until the event it is about is over, opens and unpins it', async () => {
  fetched.events = [
    event({
      kind: 31923,
      tags: [
        ['d', 'fest'],
        ['title', 'Summer Fest'],
        ['start', String(end - 3600)],
        ['end', String(end)],
      ],
    }),
  ];
  const { state, tree, lines } = await menu({ post: '', pinned: [] });
  const { pin, press } = await pinDialog();
  const choices = () => pin.shadowRoot?.querySelector('str-choice-list');
  await expect.poll(() => choices()?.options.length).toBe(3);
  expect(choices()?.options[2]?.label).toContain('Summer Fest');
  choices()?.dispatchEvent(new CustomEvent('change', { detail: 'event' }));
  await press('primary');
  expect(state.pinned).toEqual([{ post: post.id, label: 'Bands I want to see', until: end }]);
  await expect.poll(lines).toEqual(['Bands I want to see']);

  const id = tree()?.items[0]?.id;
  tree()?.dispatchEvent(new CustomEvent('str-select', { detail: { selected: id } }));
  expect(state).toMatchObject({ post: post.id, chat: '', manifest: '' });
  await expect.poll(() => tree()?.selected).toBe(id);

  await press('button');
  expect(state.pinned).toEqual([]);
  await expect.poll(lines).toEqual([]);
});

it('goes from the menu by itself when its time is over', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  const until = Math.floor(Date.now() / 1000) + 60;
  const { nav, lines } = await menu({
    post: '',
    pinned: [{ post: post.id, label: 'My picks', until }],
  });
  expect(lines()).toEqual(['My picks']);
  vi.advanceTimersByTime(62_000);
  await nav.updateComplete;
  expect(lines()).toEqual([]);
  vi.useRealTimers();
});
