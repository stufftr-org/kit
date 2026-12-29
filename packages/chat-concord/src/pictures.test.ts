import { createChat, memoryChatStore } from '@stufftr/chat';
import { ok } from '@stufftr/core/helpers/result';
import { sha256Hex } from '@stufftr/plugin-media';
import { type TestAccount, testAccount, unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { managerOf } from './managers';
import type { PictureTools } from './pictures';
import { memoryStorage } from './storage';
import { concordTransport } from './transport';

const RELAYS = ['wss://relay.example.com'];
const SERVER = 'https://media.example.com';
const WAIT = { timeout: 15_000, interval: 50 };
const stops: Array<() => void> = [];

/** What the media server holds, by hash */
const files = new Map<string, Uint8Array>();
/** The "small picture" is the picture's text */
const tools: PictureTools = {
  thumbnail: async (picture) => `data:,${await picture.text()}`,
  upload: async (data) => {
    const sha256 = await sha256Hex(data);
    files.set(sha256, data);
    return ok([{ sha256, servers: [SERVER] }] as never);
  },
};

const open = async (account: TestAccount, storage = memoryStorage()) => {
  const chat = await createChat({
    store: memoryChatStore(),
    signer: account.signer,
    transports: [concordTransport({ relays: RELAYS, pictures: tools, storage: () => storage })],
  });
  stops.push(() => chat.stop());
  const manager = managerOf(account.pubkey);
  if (!manager) throw new Error('No manager');
  await chat.preview('concord', 'nothing');
  const picture = async () => (await chat.list())[0]?.conversation.community?.picture;
  return { chat, manager, picture };
};

describe("communities' pictures", () => {
  const load = vi.fn(async (url: string | URL | Request) => {
    const file = files.get(/[0-9a-f]{64}/.exec(String(url))?.[0] ?? '');
    return file ? new Response(file as BodyInit) : new Response('', { status: 404 });
  });
  beforeAll(() => {
    installTestRelay();
    vi.stubGlobal('fetch', load);
  });
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  it('are encrypted, show for the members, and again after a start without a download', async () => {
    const [owner, reader] = [await open(testAccount()), testAccount()];
    const id = unwrap(await owner.manager.create('Bakers')).community?.id ?? '';
    unwrap(await owner.manager.setPicture(id, new Blob(['GIF89a bread'], { type: 'image/png' })));
    await vi.waitFor(async () => expect(await owner.picture()).toBe('data:,GIF89a bread'), WAIT);
    expect(files.size).toBe(1);
    expect(new TextDecoder().decode([...files.values()][0])).not.toContain('bread');

    const storage = memoryStorage();
    const { url } = unwrap(await owner.manager.invite(id));
    const first = await open(reader, storage);
    unwrap(await first.chat.open('concord', url));
    await vi.waitFor(async () => expect(await first.picture()).toBe('data:,GIF89a bread'), WAIT);
    const kept = () => storage.getItem('stufftr:pictures');
    await vi.waitFor(async () => expect(await kept()).toBeTruthy(), WAIT);
    expect(await kept()).not.toContain('bread');
    first.chat.stop();

    load.mockClear();
    const again = await open(reader, storage);
    await vi.waitFor(async () => expect(await again.picture()).toBe('data:,GIF89a bread'), WAIT);
    expect(load.mock.calls.filter(([u]) => String(u).startsWith(SERVER))).toEqual([]);

    unwrap(await owner.manager.setPicture(id, undefined));
    await vi.waitFor(async () => expect(await again.picture()).toBeUndefined(), WAIT);
    await vi.waitFor(async () => expect(await owner.picture()).toBeUndefined(), WAIT);
  }, 60_000);
});
