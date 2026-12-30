import 'fake-indexeddb/auto';
import type { SignedEntry, SignedEvent } from '@stufftr/signer';
import { beforeEach, expect, it, vi } from 'vitest';
import { draftItem, type OutboxItem, signedItem } from '../item';

const event: SignedEvent = {
  id: 'post',
  pubkey: 'me',
  sig: 'sig',
  kind: 1,
  created_at: 100,
  content: 'Later',
  tags: [],
};
const waiting = signedItem({ pubkey: 'me', events: [{ event, relays: [] }] });
/** Queued unsigned: the signer signs it when it is sent */
const unsigned: OutboxItem = { ...waiting, id: 'unsigned', events: [], signLater: true };

let reader: string | undefined;
let told: () => void = () => undefined;
const asked = vi.fn(async () => reader);
const publish = vi.fn(async (entries: SignedEntry[]) =>
  entries.map((e) => ({ id: e.event.id, ok: true, relays: [] }))
);
const sign = vi.fn(async () => [{ event: { ...event, id: 'signed now' }, relays: [] }]);

/** A page loaded with these items in the browser: its module state is new */
const newPage = async (kept: OutboxItem[]) => {
  vi.resetModules();
  vi.doMock('@stufftr/signer', async (original) => ({
    ...(await original<object>()),
    knownPublicKey: () => reader,
    getPublicKey: asked,
    onKnownPublicKeyChange: (listener: () => void) => {
      told = listener;
      return () => undefined;
    },
  }));
  const { indexedDbStorage } = await import('./indexedDb');
  const storage = indexedDbStorage();
  for (const { id } of await storage.items()) await storage.removeItem(id);
  for (const item of kept) await storage.putItem(item);
  const page = await import('./runner');
  page.registerOutboxJobs({ publish: publish as never, sign: sign as never });
  return page;
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));
const sent = () => publish.mock.calls.flatMap(([entries]) => entries.map((e) => e.event.id));

beforeEach(() => {
  reader = 'me';
  vi.clearAllMocks();
});

it('sends a post that waits from an earlier visit', async () => {
  const { runOutboxWhenWaiting } = await newPage([waiting]);
  runOutboxWhenWaiting(async () => true);
  await vi.waitFor(() => expect(sent()).toEqual(['post']));
});

it('starts nothing for drafts, for an empty queue, or for posts of someone else', async () => {
  for (const kept of [
    [],
    [draftItem({ pubkey: 'me', draft: { values: {} } as never })],
    [{ ...waiting, pubkey: 'other' }],
  ]) {
    const { runOutboxWhenWaiting } = await newPage(kept);
    const prepare = vi.fn(async () => true);
    runOutboxWhenWaiting(prepare);
    await settled();
    expect(prepare).not.toHaveBeenCalled();
    expect(sent()).toEqual([]);
  }
});

it('sends what is signed before the page knows the reader, without asking; the rest after', async () => {
  reader = undefined;
  const { runOutboxWhenWaiting, startOutboxRunner, browserOutbox } = await newPage([
    waiting,
    unsigned,
  ]);
  runOutboxWhenWaiting(async () => true);
  await vi.waitFor(() => expect(sent()).toEqual(['post']));
  await settled();
  expect(sign).not.toHaveBeenCalled();
  expect(asked).not.toHaveBeenCalled();
  reader = 'me';
  startOutboxRunner(browserOutbox(), { asks: false })();
  await vi.waitFor(() => expect(sent()).toEqual(['post', 'signed now']));
});

it('looks again when the reader becomes known', async () => {
  reader = 'other';
  const { runOutboxWhenWaiting } = await newPage([waiting]);
  runOutboxWhenWaiting(async () => true);
  await settled();
  expect(sent()).toEqual([]);
  reader = 'me';
  told();
  await vi.waitFor(() => expect(sent()).toEqual(['post']));
});

it('leaves it to an app that says so', async () => {
  const { runOutboxWhenWaiting } = await newPage([waiting]);
  runOutboxWhenWaiting(async () => false);
  await settled();
  expect(sent()).toEqual([]);
});

it("doesn't make the outbox while looking: sync may still say where its items are", async () => {
  const { runOutboxWhenWaiting, setBrowserOutboxItems } = await newPage([]);
  runOutboxWhenWaiting(async () => true);
  await settled();
  expect(() => setBrowserOutboxItems({} as never)).not.toThrow();
});
