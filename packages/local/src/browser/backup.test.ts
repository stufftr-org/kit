import 'fake-indexeddb/auto';
import type { AccountSigner, SignedEvent } from '@stufftr/signer';
import * as nip44 from 'nostr-tools/nip44';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { beforeEach, describe, expect, it } from 'vitest';
import { backupParts, loadBackup, registerBackupPart, saveBackup } from '../backup';
import { memoryCacheBackend } from '../cacheBackend';
import { cacheStore } from '../cacheStore';
import type { OfflineCache } from '../idb/offlineCache';
import { draftItem, nextStep, type OutboxItem } from '../item';
import { registerLocalBackup } from './backup';
import { browserOutbox } from './runner';
import { setRunningParts } from './running';

const account = () => {
  const key = generateSecretKey();
  const nip44Of: AccountSigner['nip44'] = {
    encrypt: async (other, text) => nip44.encrypt(text, nip44.getConversationKey(key, other)),
    decrypt: async (other, text) => nip44.decrypt(text, nip44.getConversationKey(key, other)),
  };
  return { key, pubkey: getPublicKey(key), signer: { nip44: nip44Of } };
};
const me = account();
const other = account();
const post = (content: string, from = me): SignedEvent =>
  JSON.parse(
    JSON.stringify(finalizeEvent({ kind: 1, created_at: 1, tags: [], content }, from.key))
  );
const saved = async (): Promise<Uint8Array> => {
  const file = await saveBackup(me.pubkey);
  if (!file.success) throw file.error;
  return file.data;
};
const newCache = () => {
  const store = cacheStore(memoryCacheBackend(), { plan: { pubkey: me.pubkey } });
  setRunningParts({ cache: { store } as unknown as OfflineCache });
  return store;
};
const contents = async (store: ReturnType<typeof newCache>) => {
  const found = await store.query([{ authors: [me.pubkey] }]);
  return found.success ? found.data.map((event) => event.content) : [];
};
const values = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => void values.set(name, value),
    removeItem: (name: string) => void values.delete(name),
    key: (at: number) => [...values.keys()][at] ?? null,
    get length() {
      return values.size;
    },
  },
});

describe('the backup file', () => {
  beforeEach(async () => {
    registerLocalBackup();
    values.clear();
    for (const item of await browserOutbox().list()) await browserOutbox().remove(item.id);
  });

  it('is readable by the account’s signer alone, and only as its own', async () => {
    const store = newCache();
    await store.publish(post('my secret plan'));
    const file = await saved();
    expect(new TextDecoder().decode(file)).not.toContain('my secret plan');
    expect(await loadBackup(other.pubkey, other.signer, file)).toMatchObject({
      success: false,
      error: { message: 'This file is of another account' },
    });
    expect((await loadBackup(me.pubkey, other.signer, file)).success).toBe(false);
    const text = new TextEncoder().encode('{"a":1}\nx');
    expect(await loadBackup(me.pubkey, me.signer, text)).toMatchObject({
      error: { message: 'This is not a backup file' },
    });
  });

  it('brings the user’s posts back once, and none that isn’t signed', async () => {
    await newCache().publish(post('kept'));
    const file = await saved();
    const fresh = newCache();
    const first = await loadBackup(me.pubkey, me.signer, file);
    expect(first.success && first.data).toContainEqual({ id: 'events', added: 1 });
    expect(await contents(fresh)).toEqual(['kept']);
    const again = await loadBackup(me.pubkey, me.signer, file);
    expect(again.success && again.data).toContainEqual({ id: 'events', added: 0 });

    const events = backupParts().find((part) => part.id === 'events');
    const forged = { ...post('real'), content: 'forged' };
    expect(await events?.restore(me.pubkey, [forged, post('of another', other), null])).toBe(0);
    expect(await contents(fresh)).toEqual(['kept']);
  });

  it('brings drafts and their photos back; a post that waited isn’t sent by itself', async () => {
    const outbox = browserOutbox();
    const upload = {
      fileKey: 'photo',
      sha256: 'x',
      url: 'pending:x',
      server: '',
      type: 'image/png',
      size: 3,
    };
    const draft = {
      ...draftItem({ pubkey: me.pubkey, title: 'Draft', draft: { manifest: {}, formData: {} } }),
      uploads: [upload],
      device: 'another',
    };
    await outbox.add(draft, {
      photo: new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' }),
    });
    const waiting: OutboxItem = {
      ...draftItem({ pubkey: me.pubkey, title: 'Post', draft: { manifest: {}, formData: {} } }),
      state: 'waiting',
      events: [{ event: post('later'), relays: [] }],
    };
    await outbox.add(waiting);
    const file = await saved();
    await outbox.remove(draft.id);
    await outbox.remove(waiting.id);

    expect(await loadBackup(me.pubkey, me.signer, file)).toMatchObject({ success: true });
    const items = await outbox.list(me.pubkey);
    expect(items.map((item) => item.title).sort()).toEqual(['Draft', 'Post']);
    const photo = await outbox.file('photo');
    expect(new Uint8Array((await photo?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(
      new Uint8Array([1, 2, 3])
    );
    expect(items.find((item) => item.id === draft.id)?.device).not.toBe('another');
    const post2 = items.find((item) => item.id === waiting.id) as OutboxItem;
    expect(post2.state).toBe('failed');
    expect(nextStep(post2)).toBe('none');
    expect(nextStep(post2, { force: true })).toBe('publish');
  });

  it('keeps settings, also passwords, but no Nostr secret key and no chats, and never changes one that is here', async () => {
    values.set('stufftr:setting:units', '"metric"');
    values.set('stufftr:setting:view', '"map"');
    values.set('stufftr:setting:apiKey', '"abc"');
    values.set('stufftr:setting:signer', `"nsec1${'q'.repeat(58)}"`);
    values.set('stufftr:setting:chat:x:y', '{}');
    const settings = backupParts().find((part) => part.id === 'settings');
    expect(await settings?.save(me.pubkey)).toEqual({
      'stufftr:setting:': { units: 'metric', view: 'map', apiKey: 'abc' },
      'stufftr:kept:': {},
    });
    const file = await saved();
    values.clear();
    values.set('stufftr:setting:view', '"list"');
    await loadBackup(me.pubkey, me.signer, file);
    expect(Object.fromEntries(values)).toEqual({
      'stufftr:setting:units': '"metric"',
      'stufftr:setting:apiKey': '"abc"',
      'stufftr:setting:view': '"list"',
    });
  });

  it('says which part couldn’t be loaded, and loads the others', async () => {
    const undo = registerBackupPart({
      id: 'bad',
      label: 'Bad',
      save: async () => 1,
      restore: () => Promise.reject(new Error('no')),
    });
    const file = await saved();
    const loaded = await loadBackup(me.pubkey, me.signer, file);
    expect(loaded.success && loaded.data).toContainEqual({ id: 'bad', added: 0, error: 'no' });
    expect(loaded.success && loaded.data.length).toBeGreaterThan(1);
    undo();
  });
});
