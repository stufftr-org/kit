// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keeperOf, registerKeeper, writeKept } from '../keep';
import { clearKeepChoices } from '../keepChoices';
import { memorySettings } from '../settings';
import { readStoreChoices } from '../storeChoices';
import { registerStores } from '../storeRegistry';
import { chooseOwnPlace } from '../storeSettings';

/** The synced side: the settings in the user's Evolu database */
const synced = vi.hoisted(() => ({ store: undefined as unknown }));

vi.mock('./open', async () => {
  return {
    openEvolustr: () => ({
      ok: true,
      client: {
        connect: async () => ({ ok: true, value: { state: 'ready' } }),
        logout: async () => {},
        status: () => null,
      },
      evolu: () => ({}),
      onOtherTab: () => {},
      onStep: () => {},
      onFailure: () => {},
      onReopen: () => {},
      watch: () => {},
      followRelays: () => {},
      openEpochs: async () => undefined,
      onDetails: () => {},
      details: async () => undefined,
      close: () => {},
    }),
    evoluItemStore: () => ({
      items: async () => [],
      putItem: async () => {},
      removeItem: async () => {},
      onChange: () => () => {},
    }),
    evoluSettingsStore: () => synced.store,
  };
});

const { startEvolustrSync: start } = await import('./evolustrSync');
synced.store = memorySettings();
const syncedStore = () => synced.store as ReturnType<typeof memorySettings>;
const syncedKept = async () =>
  Object.fromEntries(
    Object.entries(await syncedStore().all()).filter(([name]) => name.startsWith('kept:'))
  );

const stops: (() => unknown)[] = [];
/** Turned off after the test: one page has one sync */
const startEvolustrSync: typeof start = (options) => {
  const sync = start(options);
  stops.push(() => sync.turnOff());
  return sync;
};
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
  clearKeepChoices();
  localStorage.clear();
  for (const name of Object.keys(await syncedStore().all())) await syncedStore().remove(name);
});

describe('kept settings in sync (#713, Q29)', () => {
  it('startEvolustrSync registers no private keeper with keepSettings: false', () => {
    const mine = {
      read: async () => ({ success: true as const, data: 'mine' }),
      write: async () => ({ success: true as const, data: undefined }),
    };
    stops.push(registerKeeper('private', mine));
    startEvolustrSync({ settleMs: 0, outbox: false, keepSettings: false });
    expect(keeperOf('private')).toBe(mine);
  });

  it('waits on this device until sync is active, then goes over without asking', async () => {
    const sync = startEvolustrSync({ settleMs: 0, outbox: false });
    expect((await writeKept('private', 'theme', { scheme: 'dark' })).success).toBe(true);
    expect(await syncedKept()).toEqual({});
    await sync.turnOn();
    expect(sync.state().state).toBe('ready');
    expect(await syncedKept()).toEqual({ 'kept:theme': { scheme: 'dark' } });
    await writeKept('private', 'genre', 'jazz');
    expect(await syncedStore().get('kept:genre')).toBe('jazz');
  });

  it('stays here once the user says so, the other devices keep theirs until removed', async () => {
    const sync = startEvolustrSync({ settleMs: 0, outbox: false });
    await writeKept('private', 'page#/genre', 'jazz');
    await sync.turnOn();
    const ref = { path: 'pages', data: 'kept' };
    chooseOwnPlace(ref, 'device');
    await sync.settled();
    expect(await sync.settings.get('kept:page#/genre')).toBe('jazz');
    await sync.settings.set('kept:page#/genre', 'blues');
    expect(await syncedStore().get('kept:page#/genre')).toBe('jazz');
    await sync.removeSynced(ref);
    expect(await syncedKept()).toEqual({});
    expect(await sync.settings.get('kept:page#/genre')).toBe('blues');
  });

  it("asks about another device's choices, and changes nothing there (#923)", async () => {
    const chosen = { drafts: { drafts: { write: ['device'], read: ['device'] } } };
    await syncedStore().set('stufftr:store-choices:laptop', { at: 5, choices: chosen });
    const sync = startEvolustrSync({ settleMs: 0, outbox: false });
    await sync.turnOn();
    expect(sync.choices()).toBe('differs');
    expect(readStoreChoices()).toEqual({});
    await sync.joinChoices(true);
    expect(sync.choices()).toBe('same');
    expect(readStoreChoices()).toEqual(chosen);
    chooseOwnPlace({ path: 'drafts', data: 'drafts' }, 'private');
    await sync.settled();
    expect(await syncedStore().get('stufftr:store-choices:laptop')).toMatchObject({
      choices: chosen,
    });
    expect(sync.choices()).toBe('same');
  });

  it('keeps a key here that was kept here before choices were by path', async () => {
    localStorage.setItem('stufftr:evolustr-sync:local-only', '["app:key"]');
    localStorage.setItem('stufftr:setting:app:key', '"sk-1"');
    const key = { path: 'services/app/one', data: 'key' };
    const data = {
      key: {
        label: 'Key',
        default: 'private',
        max: 'private',
        merge: 'newest',
        secret: true,
        readers: ['StrApp'],
      },
    } as const;
    const sync = startEvolustrSync({ settleMs: 0, outbox: false });
    // Its package registers later, once sync runs
    await sync.turnOn();
    stops.push(
      registerStores({
        id: 'services/app',
        label: 'App',
        stores: { path: 'services/app/${service}', data },
        setting: (name) => (name === 'app:key' ? key : undefined),
      })
    );
    await sync.settled();
    expect(await syncedStore().get('app:key')).toBeUndefined();
    expect(await sync.settings.get('app:key')).toBe('sk-1');
    chooseOwnPlace(key, 'private');
    await sync.settled();
    expect(await syncedStore().get('app:key')).toBe('sk-1');
  });
});
