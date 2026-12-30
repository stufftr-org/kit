import type { NostrTag } from '@stufftr/core/nostr/event';
import type { SignedEntry, SignedEvent } from '@stufftr/signer';
import { describe, expect, it, vi } from 'vitest';
import {
  draftItem,
  INTERRUPTED_AFTER_SECONDS,
  itemActions,
  nextStep,
  type OutboxUpload,
  signedItem,
  withState,
} from './item';
import { CANCELLED, createOutbox } from './outbox';
import { memoryStorage } from './storage';

const nowSecondsPlus = (s: number) => Math.floor(Date.now() / 1000) + s;

const event = (id: string, tags: NostrTag[] = [], content = ''): SignedEvent => ({
  id,
  pubkey: 'pk',
  sig: 'sig',
  kind: 1,
  created_at: 100,
  content,
  tags,
});
const entry = (id: string, tags: NostrTag[] = []): SignedEntry => ({
  event: event(id, tags),
  relays: ['wss://r1'],
});
const photo: OutboxUpload = {
  fileKey: 'f1',
  sha256: 'abc',
  url: 'https://blossom.example/abc.jpg',
  server: 'https://blossom.example',
  type: 'image/jpeg',
  size: 3,
  auth: event('auth'),
};

describe('a run hanging in the same page', () => {
  it('is taken over once interrupted, and the old run stops when it wakes up', async () => {
    const storage = memoryStorage();
    let wake: (url: string) => void = () => undefined;
    const upload = vi
      .fn()
      .mockImplementationOnce(() => new Promise<string>((resolve) => (wake = resolve)))
      .mockResolvedValue('https://blossom.example/abc.jpg');
    const publish = vi.fn(async (entries: SignedEntry[]) =>
      entries.map((e) => ({ id: e.event.id, ok: true, relays: [] }))
    );
    const box = createOutbox(storage, { upload, publish: publish as never });
    const item = {
      ...signedItem({ pubkey: 'pk', events: [entry('post')], now: 100 }),
      uploads: [photo],
    };
    await box.add(item, { f1: new Blob(['a']) });
    const hanging = box.run(item.id, { wifi: true });
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    // Still running and not stuck long: nothing happens
    expect((await box.run(item.id, { wifi: true }))?.state).toBe('uploading');
    const later = nowSecondsPlus(INTERRUPTED_AFTER_SECONDS + 1);
    expect((await box.run(item.id, { wifi: true, now: later }))?.state).toBe('published');
    wake('https://blossom.example/abc.jpg');
    await hanging;
    expect(publish).toHaveBeenCalledTimes(1);
  });
});

describe('a run stopped from outside', () => {
  const hangingUpload = () => {
    let signal: AbortSignal | undefined;
    let wake: (url: string) => void = () => undefined;
    const upload = vi
      .fn()
      .mockImplementationOnce((_u: OutboxUpload, _f: Blob, options?: { signal?: AbortSignal }) => {
        signal = options?.signal;
        return new Promise<string>((resolve) => (wake = resolve));
      })
      .mockResolvedValue('https://blossom.example/abc.jpg');
    return { upload, signal: () => signal, wake: (url: string) => wake(url) };
  };
  const published = () =>
    vi.fn(async (entries: SignedEntry[]) =>
      entries.map((e) => ({ id: e.event.id, ok: true, relays: [] }))
    );
  const withPhoto = () => ({
    ...signedItem({ pubkey: 'pk', events: [entry('post')], now: 100 }),
    uploads: [photo],
  });

  it('stops when the item is removed while uploading', async () => {
    const storage = memoryStorage();
    const hanging = hangingUpload();
    const publish = published();
    const box = createOutbox(storage, { upload: hanging.upload, publish: publish as never });
    const item = withPhoto();
    await box.add(item, { f1: new Blob(['a']) });
    const run = box.run(item.id, { wifi: true });
    await vi.waitFor(() => expect(hanging.upload).toHaveBeenCalledTimes(1));
    await box.remove(item.id);
    expect(hanging.signal()?.aborted).toBe(true);
    hanging.wake('https://blossom.example/abc.jpg');
    expect(await run).toBeUndefined();
    expect(publish).not.toHaveBeenCalled();
    expect(await storage.items()).toEqual([]);
  });

  it('stops when the item is removed while the signer is asked', async () => {
    const storage = memoryStorage();
    let answer: (entries: SignedEntry[]) => void = () => undefined;
    const sign = vi.fn(() => new Promise<SignedEntry[]>((resolve) => (answer = resolve)));
    const publish = published();
    const box = createOutbox(storage, { sign, publish: publish as never });
    const item = draftItem({ pubkey: 'pk', draft: {} as never });
    await box.add({ ...item, state: 'waiting', signLater: true });
    const run = box.run(item.id);
    await vi.waitFor(() => expect(sign).toHaveBeenCalledTimes(1));
    await box.remove(item.id);
    answer([entry('post')]);
    expect(await run).toBeUndefined();
    expect(publish).not.toHaveBeenCalled();
    expect(await storage.items()).toEqual([]);
  });

  it('aborts the old upload when an interrupted run is taken over', async () => {
    const storage = memoryStorage();
    const hanging = hangingUpload();
    const box = createOutbox(storage, { upload: hanging.upload, publish: published() as never });
    const item = withPhoto();
    await box.add(item, { f1: new Blob(['a']) });
    void box.run(item.id, { wifi: true });
    await vi.waitFor(() => expect(hanging.upload).toHaveBeenCalledTimes(1));
    const later = nowSecondsPlus(INTERRUPTED_AFTER_SECONDS + 1);
    await box.run(item.id, { wifi: true, now: later });
    expect(hanging.signal()?.aborted).toBe(true);
  });

  it('keeps the newer state when a publish ends after a cancel', async () => {
    const storage = memoryStorage();
    let sent: () => void = () => undefined;
    const publish = vi.fn(
      (entries: SignedEntry[]) =>
        new Promise(
          (resolve) =>
            (sent = () => resolve(entries.map((e) => ({ id: e.event.id, ok: true, relays: [] }))))
        )
    );
    const box = createOutbox(storage, { publish: publish as never });
    const item = signedItem({ pubkey: 'pk', events: [entry('post')], now: 100 });
    await box.add(item);
    const run = box.run(item.id);
    await vi.waitFor(() => expect(publish).toHaveBeenCalledTimes(1));
    await box.cancel(item.id);
    sent();
    expect(await run).toMatchObject({ state: 'failed', error: CANCELLED });
    expect(await storage.items()).toHaveLength(1);
  });

  it('counts an upload making progress as running, not interrupted', async () => {
    const storage = memoryStorage();
    let wake: (url: string) => void = () => undefined;
    const upload = vi
      .fn()
      .mockResolvedValueOnce('https://blossom.example/abc.jpg')
      .mockImplementationOnce(() => new Promise<string>((resolve) => (wake = resolve)));
    const box = createOutbox(storage, { upload, publish: published() as never });
    const item = {
      ...withPhoto(),
      uploads: [photo, { ...photo, fileKey: 'f2', sha256: 'def' }],
    };
    await box.add(item, { f1: new Blob(['a']), f2: new Blob(['b']) });
    const started = await box.update(item);
    await storage.putItem({ ...started, updatedAt: 100 });
    const run = box.run(item.id, { wifi: true });
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
    const [now] = await storage.items();
    expect(now?.updatedAt).toBeGreaterThan(100);
    expect(itemActions(now as never)).toContain('cancel');
    wake('https://blossom.example/def.jpg');
    await run;
  });

  it("doesn't upload an item whose files are on another device", () => {
    const item = { ...withPhoto(), device: 'phone' };
    expect(nextStep(item, { wifi: true, device: 'laptop' })).toBe('none');
    expect(nextStep(item, { wifi: true, device: 'phone' })).toBe('upload');
    expect(
      nextStep({ ...item, uploads: [{ ...photo, uploaded: true }] }, { device: 'laptop' })
    ).toBe('publish');
  });

  it('runs an item in one outbox only when two share the storage and a lock', async () => {
    const storage = memoryStorage();
    const held = new Set<string>();
    const lock = async (id: string, _o: unknown, run: () => Promise<void>) => {
      if (held.has(id)) return;
      held.add(id);
      try {
        await run();
      } finally {
        held.delete(id);
      }
    };
    let answer: (entries: SignedEntry[]) => void = () => undefined;
    const sign = vi.fn(() => new Promise<SignedEntry[]>((resolve) => (answer = resolve)));
    const publish = published();
    const jobs = { sign, publish: publish as never };
    const tabA = createOutbox(storage, jobs, { lock });
    const tabB = createOutbox(storage, jobs, { lock });
    const item = draftItem({ pubkey: 'pk', draft: {} as never });
    await tabA.add({ ...item, state: 'waiting', signLater: true });
    const runA = tabA.run(item.id);
    await vi.waitFor(() => expect(sign).toHaveBeenCalledTimes(1));
    expect((await tabB.run(item.id))?.state).toBe('waiting');
    answer([entry('post')]);
    expect((await runA)?.state).toBe('published');
    expect(sign).toHaveBeenCalledTimes(1);
  });
});

describe('cancelling a run', () => {
  it('aborts the upload, fails the item as cancelled, and a retry finishes it', async () => {
    const storage = memoryStorage();
    let signal: AbortSignal | undefined;
    let wake: (url: string) => void = () => undefined;
    const upload = vi
      .fn()
      .mockImplementationOnce((_u: OutboxUpload, _f: Blob, options?: { signal?: AbortSignal }) => {
        signal = options?.signal;
        return new Promise<string>((resolve) => (wake = resolve));
      })
      .mockResolvedValue('https://blossom.example/abc.jpg');
    const publish = vi.fn(async (entries: SignedEntry[]) =>
      entries.map((e) => ({ id: e.event.id, ok: true, relays: [] }))
    );
    const box = createOutbox(storage, { upload, publish: publish as never });
    const item = {
      ...signedItem({ pubkey: 'pk', events: [entry('post')], now: 100 }),
      uploads: [photo],
    };
    await box.add(item, { f1: new Blob(['a']) });
    const hanging = box.run(item.id, { wifi: true });
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    const cancelled = await box.cancel(item.id);
    expect(signal?.aborted).toBe(true);
    expect(cancelled).toMatchObject({ state: 'failed', error: CANCELLED });
    expect(itemActions(cancelled as never)).toEqual(['retry', 'remove']);
    // The old run waking up later changes nothing
    wake('https://blossom.example/abc.jpg');
    expect((await hanging)?.state).toBe('failed');
    expect(publish).not.toHaveBeenCalled();
    expect((await box.run(item.id, { wifi: true, force: true }))?.state).toBe('published');
  });

  it('frees an item left running by an earlier page', async () => {
    const storage = memoryStorage();
    const item = withState(
      signedItem({ pubkey: 'pk', events: [entry('post')], now: 100 }),
      'publishing'
    );
    await storage.putItem(item);
    expect((await createOutbox(storage).cancel(item.id))?.state).toBe('failed');
  });
});

describe('an item for a private space (#790)', () => {
  const item = (id: string) => ({
    ...draftItem({ pubkey: 'pk', id, draft: { manifest: {}, formData: {}, space: 'g1' } }),
    state: 'waiting' as const,
    signLater: true,
    uploads: [photo],
  });
  const files = { f1: new Blob(['x']) };
  const upload = vi.fn(async () => 'https://blossom.example/enc#aes-gcm.k.n.jpg');
  const publish = vi.fn(async () => []);
  const sign = async () => [entry('post')];

  it('waits until its space is open, then goes there only, its files encrypted once', async () => {
    const send = vi.fn(async (entries: SignedEntry[]) =>
      entries.map((e) => ({ id: e.event.id, ok: true }))
    );
    send.mockRejectedValueOnce(new Error('Space is full'));
    const space = vi.fn(() => send);
    const outbox = createOutbox(memoryStorage(), { upload, publish, sign, space });
    await outbox.add(item('a'), files);
    for (const spaces of [undefined, [], ['other']]) {
      expect((await outbox.run('a', { force: true, spaces }))?.state).toBe('waiting');
    }
    expect(upload).not.toHaveBeenCalled();
    const failed = await outbox.run('a', { force: true, spaces: ['g1'] });
    expect([failed?.state, failed?.error]).toEqual(['failed', 'Space is full']);
    expect((await outbox.run('a', { force: true, spaces: ['g1'] }))?.state).toBe('published');
    expect(space).toHaveBeenCalledWith('g1');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0]).toEqual([
      photo,
      expect.any(Blob),
      expect.objectContaining({ encrypt: true }),
    ]);
    expect(publish).not.toHaveBeenCalled();
  });

  it('fails without a way to spaces, before uploading: never sent to relays', async () => {
    upload.mockClear();
    const outbox = createOutbox(memoryStorage(), { upload, publish, sign });
    await outbox.add(item('b'), files);
    const failed = await outbox.run('b', { force: true, spaces: ['g1'] });
    expect(failed?.error).toBe('No private spaces here');
    expect(upload).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });
});

it('an item whose job the page has not loaded waits on, instead of failing', async () => {
  const storage = memoryStorage();
  const box = createOutbox(storage, {});
  const item = { ...signedItem({ pubkey: 'pk', events: [entry('post')] }), uploads: [photo] };
  await box.add(item, { f1: new Blob(['a']) });
  expect(await box.runAll('pk', { wifi: true })).toEqual([]);
  expect((await storage.items())[0]?.state).toBe('waiting');
});
