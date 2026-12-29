// @vitest-environment happy-dom

import { readEncryptedFileUrl } from '@stufftr/core/nostr/encryptedFile';
import { deferredUploadsIn, memoryStore, type OutboxItem } from '@stufftr/local';
import { browserOutbox, outboxConditions } from '@stufftr/local/browser';
import { addSpace } from '@stufftr/local/private';
import { prepareUploadLater } from '@stufftr/plugin-media/browser';
import '@stufftr/plugin-media/web';
import type { PublishRequest } from '@stufftr/posts';
import { loadShownUrl } from '@stufftr/posts/browser';
import { type SignedEvent, setDryRun, signAndPublish } from '@stufftr/signer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { postPublisher } from './postSettings';

vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchBlossomServers: async () => ['https://mine.example'],
}));

// The browser outbox in memory, with the jobs the packages register
vi.mock('@stufftr/local/browser', async (original) => {
  const real = await original<typeof import('@stufftr/local/browser')>();
  const { createOutbox, memoryStorage } = await import('@stufftr/local');
  const { spaceSender } = await import('@stufftr/local/private');
  const jobs: Parameters<typeof real.registerOutboxJobs>[0] = { space: spaceSender };
  const box = createOutbox(memoryStorage(), () => jobs);
  return {
    ...real,
    browserOutbox: () => box,
    ensureOutboxRunner: () => {},
    registerOutboxJobs: (more: typeof jobs) => {
      Object.assign(jobs, more);
      return real.registerOutboxJobs(more);
    },
  };
});

/** The file server: what it holds, by hash */
const server = new Map<string, Blob>();
const puts: { hash: string; body: Blob }[] = [];
const answer = (hash: string) =>
  JSON.stringify({ url: `https://mine.example/${hash}`, sha256: hash });

class FakeXhr {
  status = 200;
  responseText = '';
  upload = new EventTarget();
  _events = new EventTarget();
  _hash = '';
  addEventListener = (type: string, listener: () => void) =>
    this._events.addEventListener(type, listener);
  open() {}
  getResponseHeader = () => null;
  setRequestHeader(name: string, value: string) {
    if (name === 'X-SHA-256') this._hash = value;
  }
  abort() {}
  send(body: Blob) {
    puts.push({ hash: this._hash, body });
    server.set(this._hash, body);
    this.responseText = answer(this._hash);
    setTimeout(() => this._events.dispatchEvent(new Event('load')), 0);
  }
}

const published: SignedEvent[] = [];
const fallback = vi.fn(async (request: PublishRequest) => {
  const { signedEvent } = await signAndPublish(
    {
      kind: 1,
      pubkey: 'pk',
      created_at: 1,
      tags: [],
      content: String(request.values.text),
    },
    []
  );
  published.push(signedEvent);
  return { events: [signedEvent], afterPublishErrors: [] };
});

const store = memoryStore();
let stop = () => {};
beforeEach(() => {
  let ids = 0;
  Object.assign(window, {
    nostr: {
      getPublicKey: async () => 'pk',
      signEvent: async (event: object) => ({ ...event, id: `id${ids++}`, sig: 'sig' }),
    },
  });
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const body = server.get(/[0-9a-f]{64}/.exec(url)?.[0] ?? '');
    return new Response(init?.method === 'HEAD' ? null : body, { status: body ? 200 : 404 });
  });
  stop = addSpace({ id: 'g1', name: 'Prague punks', store });
});
afterEach(() => {
  stop();
  setDryRun(false);
  server.clear();
  puts.length = 0;
  published.length = 0;
  fallback.mockClear();
  vi.unstubAllGlobals();
});

/** A post whose text links a photo that waits; its text and what publishing asks for */
async function waiting(content: string, atPublish = true) {
  const file = new File([content], 'pub.jpg', { type: 'image/jpeg' });
  const { url } = await prepareUploadLater(file, {}, { atPublish });
  const post = {
    id: 'p',
    version: '1',
    fields: [
      { id: 'text', type: 'string', uiPlugin: 'textarea', mapTo: [{ kind: 1, target: 'content' }] },
    ],
  };
  const request = { post, values: { text: `Hi ${url}` }, relays: ['wss://r.example'] };
  return { url, request: request as unknown as PublishRequest };
}

describe('posts like a private one (#956)', () => {
  it('aren’t searched for on relays', async () => {
    const asked: PublishRequest[] = [];
    const publisher = async (request: PublishRequest) => {
      asked.push(request);
      return { events: [], afterPublishErrors: [] };
    };
    const request = { values: {}, confirmSimilar: async () => true };
    await postPublisher({ space: 'g1' }, publisher)(request as unknown as PublishRequest);
    await postPublisher({ space: '' }, publisher)(request as unknown as PublishRequest);
    expect(asked.map((r) => !!r.confirmSimilar)).toEqual([false, true]);
  });
});

describe("a private space's photos (#790)", () => {
  it('upload encrypted when the post is published there, the key in the post only', async () => {
    const { url, request } = await waiting('in private');
    expect(url).toMatch(/^pending:/);
    expect(puts).toHaveLength(0);
    await postPublisher({ space: 'g1' }, fallback)(request);

    const link = published[0]?.content.slice('Hi '.length) ?? '';
    const encrypted = readEncryptedFileUrl(link);
    expect(encrypted?.extension).toBe('jpg');
    expect(puts).toHaveLength(1);
    expect(puts[0]?.hash).toBe(encrypted?.secret.x);
    expect(await puts[0]?.body.text()).not.toContain('in private');
    expect(puts[0]?.body.type).toBe('application/octet-stream');
    expect(encrypted?.url).not.toContain(encrypted?.secret.key);
    // The space has the post, and it shows there
    const kept = await store.query([{ kinds: [1] }]);
    expect(kept.success && kept.data.map((e) => e.content)).toContain(`Hi ${link}`);
    const shown = await loadShownUrl(link);
    expect(shown).toMatch(/^blob:/);
    expect(deferredUploadsIn(request.values)).toEqual([]);
  });

  it('wait for Wi-Fi with their post: nothing leaves before, then only into the space', async () => {
    const { url, request } = await waiting('on wifi', false);
    expect(url).toMatch(/^https:\/\/mine\.example\//);
    const { queued } = (await postPublisher({ space: 'g1' }, fallback)(request)) as {
      queued?: OutboxItem;
    };
    if (!queued) throw new Error('not queued');
    expect(queued.draft?.space).toBe('g1');
    const box = browserOutbox();
    const run = () => box.run(queued.id, { ...outboxConditions(), force: true });

    // Its space isn't open, or test mode is on: it waits, whatever is asked
    stop();
    expect((await run())?.state).toBe('waiting');
    stop = addSpace({ id: 'g1', name: 'Prague punks', store });
    setDryRun(true);
    expect((await run())?.state).toBe('waiting');
    setDryRun(false);
    expect((await box.run(queued.id, outboxConditions()))?.state).toBe('waiting');
    expect(puts).toHaveLength(0);

    const sockets = vi.fn();
    vi.stubGlobal('WebSocket', sockets);
    const sent = await run();
    expect(sent?.error).toBeUndefined();
    expect(sent?.state).toBe('published');
    expect(await box.list()).toEqual([]);
    const [event] = sent?.events ?? [];
    expect(event?.event.content).toMatch(/^Hi https:\/\/mine\.example\/.+#aes-gcm\./);
    expect(event?.event.tags).toContainEqual(['-']);
    const kept = await store.query([{ kinds: [1] }]);
    expect(kept.success && kept.data.map((e) => e.content)).toContain(event?.event.content);
    expect(await puts[0]?.body.text()).not.toContain('on wifi');
    expect(sockets).not.toHaveBeenCalled();
  });

  it('don’t wait where the app publishes the post itself: an edit sent as a comment', async () => {
    const { request } = await waiting('own publisher', false);
    await postPublisher({ space: 'g1', publisher: fallback }, fallback)(request);
    expect(published[0]?.content).toMatch(/#aes-gcm\./);
    expect(await puts[0]?.body.text()).not.toContain('own publisher');
  });

  it('aren’t uploaded again when publishing is tried again', async () => {
    const { request } = await waiting('twice');
    fallback.mockRejectedValueOnce(new Error('The signer said no'));
    const publish = postPublisher({ space: 'g1' }, fallback);
    await expect(publish(request)).rejects.toThrow('said no');
    await publish(request);
    expect(puts).toHaveLength(1);
    expect(published).toHaveLength(1);
  });

  it('upload as usual when the post goes to everyone after all', async () => {
    const { request } = await waiting('for all');
    await postPublisher({ space: '' }, fallback)(request);
    expect(published[0]?.content).toMatch(/^Hi https:\/\/mine\.example\/[0-9a-f]{64}(\.jpg)?$/);
    expect(await puts[0]?.body.text()).toBe('for all');
  });

  it('stay here when the post can’t be published there', async () => {
    const { request } = await waiting('refused');
    await expect(postPublisher({ space: 'g2' }, fallback)(request)).rejects.toThrow("isn't open");
    await expect(postPublisher({ space: 'g1', sendAt: 1 }, fallback)(request)).rejects.toThrow(
      'set time'
    );
    setDryRun(true);
    await expect(postPublisher({ space: 'g1' }, fallback)(request)).rejects.toThrow('Test mode');
    expect(puts).toHaveLength(0);
  });
});
