import { sha256Hex } from '@stufftr/core/helpers/hex';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadBlobs } from './blossomUpload';

const file = { data: new TextEncoder().encode('<h1>Hi</h1>'), type: 'text/html' };
const sign = vi.fn(
  async (template: object) => ({ ...template, pubkey: 'p', id: 'i', sig: 's' }) as never
);

/** A server's answers to uploads, by host; `HEAD` finds nothing unless `stored` */
const servers = (answer: (host: string, n: number) => number | 'down', stored = false) => {
  const puts: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init: { method: string }) => {
    const { host } = new URL(url);
    if (init.method === 'HEAD') return new Response(null, { status: stored ? 200 : 404 });
    puts.push(host);
    const status = answer(host, puts.filter((h) => h === host).length);
    if (status === 'down') throw new TypeError('Failed to fetch');
    const sha256 = await sha256Hex(file.data);
    return new Response(JSON.stringify({ url: `https://${host}/${sha256}`, sha256 }), { status });
  });
  return puts;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  sign.mockClear();
});

describe('uploadBlobs', () => {
  it("doesn't sign or upload what the servers have", async () => {
    const puts = servers(() => 200, true);
    const result = await uploadBlobs([file], ['https://a.example'], sign);
    expect(result.success && result.data[0]?.servers).toEqual(['https://a.example']);
    expect([puts.length, sign.mock.calls.length]).toEqual([0, 0]);
  });

  it("doesn't retry a broken server when another took the file", async () => {
    const puts = servers((host) => (host === 'a.example' ? 'down' : 200));
    const result = await uploadBlobs([file], ['https://a.example', 'https://b.example'], sign);
    expect(result.success && result.data[0]?.servers).toEqual(['https://b.example']);
    expect(puts).toHaveLength(2);
  });

  it('tries again when no server took it, with the same signature', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1000 });
    servers((_, n) => (n < 3 ? 'down' : 200));
    const result = await uploadBlobs([file], ['https://a.example'], sign);
    expect(result.success).toBe(true);
    expect(sign).toHaveBeenCalledTimes(1);
  });

  it('puts a file the servers refuse on a fallback one, with the same signature', async () => {
    const puts = servers((host) => (host === 'photos.example' ? 415 : 200));
    const any = ['https://any.example', 'https://other.example'];
    const result = await uploadBlobs([file], ['https://photos.example'], sign, any);
    expect(result.success && result.data[0]?.servers).toEqual(['https://any.example']);
    expect([puts, sign.mock.calls.length]).toEqual([['photos.example', 'any.example'], 1]);
  });
});
