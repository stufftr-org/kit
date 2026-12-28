import { describe, expect, it } from 'vitest';
import { markMissingUpload, missingUploadsIn } from './deferred';
import { draftItem, filesElsewhere, type OutboxItem, signedItem } from './item';
import { isSafeSetting, looksSecret, memorySettings, splitSettings } from './settings';
import { memoryStorage, type OutboxItemStore } from './storage';
import { changedElsewhere, mergeItems, splitItemStore } from './sync';
import { partList, secretLabel, syncRules } from './syncParts';

const draft = (id: string, updatedAt = 1): OutboxItem => ({
  ...draftItem({ pubkey: 'me', draft: { manifest: 'm', formData: {} } }),
  id,
  updatedAt,
});

const upload = {
  fileKey: 'f',
  sha256: 'abc',
  url: 'pending:abc',
  server: '',
  type: 'image/jpeg',
  size: 10,
};

/** A synced store that refuses writes (too big, not unlocked) */
const refusing = (): OutboxItemStore => ({
  items: async () => [],
  putItem: async () => {
    throw new Error('refused');
  },
  removeItem: async () => {},
});

describe('splitItemStore', () => {
  it('syncs drafts, keeps the rest on the device, and moves an item when that changes', async () => {
    const local = memoryStorage();
    const synced = memoryStorage();
    const items = splitItemStore(local, synced, { device: 'phone' });
    await items.putItem(draft('d'));
    expect((await synced.items()).map((i) => i.id)).toEqual(['d']);
    expect(await local.items()).toEqual([]);
    const [stored] = await synced.items();
    expect([stored?.device, stored?.updatedOn]).toEqual(['phone', 'phone']);

    // Queued for upload: it moves to this device, which holds its files
    const queued = { ...signedItem({ pubkey: 'me', events: [] }), id: 'd', device: 'phone' };
    await items.putItem(queued);
    expect((await local.items()).map((i) => i.id)).toEqual(['d']);
    expect(await synced.items()).toEqual([]);
    expect((await items.items('me')).map((i) => i.id)).toEqual(['d']);
  });

  it('lets the app choose what syncs, and keeps local what the synced store refuses', async () => {
    const local = memoryStorage();
    const none = splitItemStore(local, memoryStorage(), { device: 'a', syncs: () => false });
    await none.putItem(draft('kept'));
    expect((await local.items()).map((i) => i.id)).toEqual(['kept']);
    const local2 = memoryStorage();
    await splitItemStore(local2, refusing(), { device: 'a' }).putItem(draft('big'));
    expect((await local2.items()).map((i) => i.id)).toEqual(['big']);
  });

  it("never syncs an item queued to sign later, even when the app's rule says so", async () => {
    const local = memoryStorage();
    const synced = memoryStorage();
    const items = splitItemStore(local, synced, { device: 'a', syncs: () => true });
    const queued: OutboxItem = { ...draft('s'), state: 'waiting', signLater: true };
    await items.putItem(queued);
    expect((await local.items()).map((i) => i.id)).toEqual(['s']);
    expect(await synced.items()).toEqual([]);
    // Signed, it may sync: sent twice it's one event
    await items.putItem({ ...queued, signLater: false, state: 'waiting' });
    expect((await synced.items()).map((i) => i.id)).toEqual(['s']);
  });

  it('lists each item once, the newest version', () => {
    expect(mergeItems([draft('x', 1)], [draft('x', 5)]).map((i) => i.updatedAt)).toEqual([5]);
  });
});

describe('items from another device', () => {
  it('know where their photos are and who changed them last', () => {
    const item = { ...draft('d'), uploads: [upload], device: 'laptop', updatedOn: 'laptop' };
    expect(filesElsewhere(item, 'phone')).toBe(true);
    expect(filesElsewhere(item, 'laptop')).toBe(false);
    expect(filesElsewhere({ ...item, uploads: [] }, 'phone')).toBe(false);
    expect(changedElsewhere(item, 'phone')).toBe(true);
    expect(changedElsewhere(item, 'laptop')).toBe(false);
  });

  it("stop a form from publishing photos that aren't on this device", () => {
    markMissingUpload(upload);
    expect(missingUploadsIn({ photo: 'pending:abc' })).toEqual([upload]);
    expect(missingUploadsIn({ photo: '' })).toEqual([]);
  });
});

describe('settings', () => {
  it('sync what the app names, keep the rest local, never a Nostr secret key', async () => {
    const local = memorySettings();
    const synced = memorySettings();
    const settings = splitSettings(local, synced, (name) => name.startsWith('preset.'));
    await settings.set('preset.gig', { tags: ['live'] });
    await settings.set('theme', 'dark');
    expect(await synced.all()).toEqual({ 'preset.gig': { tags: ['live'] } });
    expect(await local.all()).toEqual({ theme: 'dark' });
    expect(await settings.all()).toEqual({ theme: 'dark', 'preset.gig': { tags: ['live'] } });
    // An API key syncs (encrypted; the user can keep it on the device), a Nostr key never
    expect((await settings.set('preset.api-key', 'sk-1')).success).toBe(true);
    expect((await settings.set('preset.note', 'nsec1abcdef')).success).toBe(false);
    expect(isSafeSetting('preset.note', 'my key is nsec1abcdef')).toBe(false);
    expect(looksSecret('gigs:api-key')).toBe(true);
    expect(looksSecret('theme')).toBe(false);
    expect(looksSecret('kept:app#private:/pinned')).toBe(false);
    expect(looksSecret('kept:app#private:/api-key')).toBe(true);
    expect(isSafeSetting('preset.relays', ['wss://a'])).toBe(true);
  });
});

describe('sync parts', () => {
  const parts = {
    drafts: { label: 'Drafts', items: (i: OutboxItem) => i.state === 'draft' },
    presets: { label: 'Presets', settings: (n: string) => n.startsWith('preset.') },
    theme: { label: 'Theme', settings: (n: string) => n === 'theme', on: false },
  };

  it('are on by default unless the app says off; the user can switch any', () => {
    expect(partList(parts, {}).map((p) => [p.name, p.on])).toEqual([
      ['drafts', true],
      ['presets', true],
      ['theme', false],
    ]);
    const rules = syncRules(parts, { presets: false, theme: true });
    expect(rules.item(draft('d'))).toBe(true);
    expect(rules.setting('preset.gig')).toBe(false);
    expect(rules.setting('theme')).toBe(true);
    expect(syncRules(parts, { drafts: false }).item(draft('d'))).toBe(false);
  });
});

describe('secret settings', () => {
  const parts = {
    settings: {
      label: 'Settings',
      settings: (n: string) => n.startsWith('app:'),
      secrets: { 'app:gemini-key': 'Gemini API key' },
    },
  };

  it('sync with their part unless the user keeps them on this device', () => {
    expect(syncRules(parts, {}).setting('app:gemini-key')).toBe(true);
    expect(syncRules(parts, {}, new Set(['app:gemini-key'])).setting('app:gemini-key')).toBe(false);
    expect(syncRules(parts, { settings: false }).setting('app:gemini-key')).toBe(false);
  });

  it('are named by the app, or by how they look', () => {
    expect(secretLabel(parts, 'app:gemini-key')).toBe('Gemini API key');
    expect(secretLabel(parts, 'app:password')).toBe('app:password');
    expect(secretLabel(parts, 'app:theme')).toBeUndefined();
  });
});
