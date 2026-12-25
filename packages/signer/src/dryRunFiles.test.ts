import { sha256Hex } from '@stufftr/core/helpers/hex';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadBlobs } from './blossomUpload';
import { clearDryRunEntries, getDryRunEntries, removeDryRunEntries, setDryRun } from './dryRun';
import { dryRunFile, dryRunFilesIn, isDryRunFile } from './dryRunFiles';
import { publishDryRunEntries } from './dryRunPublish';
import { fetchBlob } from './fetchBlob';
import { publishToRelays, type SignedEvent } from './index';
import { sendUpload, uploadBlossom } from './upload';

const SERVER = 'https://blobs.example';
const order: string[] = [];
let refuses = false;

/** A relay that takes every event */
class FakeWebSocket {
  onopen?: () => void;
  onmessage?: (message: { data: string }) => void;
  constructor() {
    setTimeout(() => this.onopen?.(), 0);
  }
  send(data: string) {
    const [type, event] = JSON.parse(data) as [string, SignedEvent];
    if (type !== 'EVENT') return;
    order.push(`event ${event.id}`);
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(['OK', event.id, true, '']) }), 0);
  }
  close() {}
}

const fetched = vi.fn(async (url: string, init?: RequestInit) => {
  order.push(`${init?.method ?? 'GET'} ${url}`);
  if (refuses) return new Response('', { status: 400 });
  const sha256 = new Headers(init?.headers).get('X-SHA-256');
  return new Response(JSON.stringify({ url: `${SERVER}/${sha256}.jpg`, sha256 }));
});

const post = (id: string, content: string): SignedEvent => ({
  id,
  pubkey: 'pk',
  sig: 'sig',
  kind: 1,
  created_at: 100,
  tags: [],
  content,
});

const photo = (text = 'photo') => new Blob([text], { type: 'image/jpeg' });
const keep = async (text?: string) =>
  (await uploadBlossom(photo(text), SERVER, await sha256Hex(photo(text)), undefined)).url;

beforeEach(() => {
  order.length = 0;
  refuses = false;
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal('window', {
    dispatchEvent: () => true,
    nostr: {
      getPublicKey: async () => 'pk',
      signEvent: async (event: object) => ({ ...event, id: 'auth', sig: 'sig' }),
    },
  });
  setDryRun(true);
});
afterEach(() => {
  clearDryRunEntries();
  setDryRun(false);
  vi.unstubAllGlobals();
});

describe('files uploaded in test mode (#827)', () => {
  it('stay on the device, under the URL they will have', async () => {
    const url = await keep();
    expect(url).toBe(`${SERVER}/${await sha256Hex(photo())}.jpg`);
    expect(isDryRunFile(url)).toBe(true);
    expect(await (await dryRunFile(`${url}#x`))?.text()).toBe('photo');
    expect(await (await fetchBlob(url))?.text()).toBe('photo');
    const blobs = await uploadBlobs(
      [{ data: new Uint8Array([1]), type: 'text/plain' }],
      [SERVER, 'https://other.example'],
      () => Promise.reject(new Error('not signed'))
    );
    expect(blobs.success && blobs.data[0]?.servers).toEqual([SERVER]);
    const request = { method: 'PUT', url: SERVER, body: photo(), headers: {} } as const;
    await expect(sendUpload(request)).rejects.toThrow('Test mode');
    expect(fetched).not.toHaveBeenCalled();
  });

  it('leave with the test post that links them, or with the log', async () => {
    const [mine, shared, form] = [await keep('mine'), await keep('shared'), await keep('form')];
    await publishToRelays(post('a', `${mine} ${shared}`), ['wss://relay.example.com']);
    await publishToRelays(post('b', shared), ['wss://relay.example.com']);
    removeDryRunEntries(['a']);
    expect([mine, shared, form].map(isDryRunFile)).toEqual([false, true, true]);
    clearDryRunEntries();
    expect([shared, form].map(isDryRunFile)).toEqual([false, false]);
    expect(await dryRunFile(shared)).toBeUndefined();
  });

  it('are uploaded before their post is published for real', async () => {
    const url = await keep();
    await publishToRelays(post('a', url), ['wss://relay.example.com']);
    expect(order).toEqual([]);
    const [result] = await publishDryRunEntries(getDryRunEntries());
    expect(result?.ok).toBe(true);
    expect(order).toEqual([`PUT ${SERVER}/upload`, 'event a']);
    expect(dryRunFilesIn(url)).toEqual([]);
  });

  it('keep their post in the log when the server refuses them', async () => {
    const url = await keep();
    await publishToRelays(post('a', url), ['wss://relay.example.com']);
    refuses = true;
    const [result] = await publishDryRunEntries(getDryRunEntries());
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('400') });
    expect(order).toEqual([`PUT ${SERVER}/upload`]);
    expect(getDryRunEntries()).toHaveLength(1);
    expect(isDryRunFile(url)).toBe(true);
  });

  it('are uploaded too when test mode was turned off before publishing', async () => {
    const url = await keep();
    setDryRun(false);
    await publishToRelays(post('a', url), ['wss://relay.example.com']);
    expect(order).toEqual([`PUT ${SERVER}/upload`, 'event a']);
  });
});
