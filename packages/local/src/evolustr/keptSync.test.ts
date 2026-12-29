// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keeperOf, registerKeeper, writeKept } from '../keep';
import { clearKeepChoices } from '../keepChoices';
import { type KeepQuestion, setKeepPrompt } from '../keepQuestion';
import { memorySettings } from '../settings';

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

const { startEvolustrSync } = await import('./evolustrSync');
synced.store = memorySettings();
const syncedStore = () => synced.store as ReturnType<typeof memorySettings>;

const stops: (() => void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0)) stop();
  clearKeepChoices();
  localStorage.clear();
  for (const name of Object.keys(await syncedStore().all())) await syncedStore().remove(name);
});

function answer(with_: 'target' | 'device' | undefined) {
  const asked: KeepQuestion[] = [];
  stops.push(
    setKeepPrompt(async (question) => {
      asked.push(question);
      return with_;
    })
  );
  return asked;
}

describe('kept settings in sync (#713, Q29)', () => {
  it('startEvolustrSync registers no private keeper with keepSettings: false', () => {
    const mine = {
      read: async () => ({ success: true as const, data: 'mine' }),
      write: async () => ({ success: true as const, data: undefined }),
    };
    stops.push(registerKeeper('private', mine));
    const sync = startEvolustrSync({ settleMs: 0, outbox: false, keepSettings: false });
    expect(keeperOf('private')).toBe(mine);
    expect(sync.parts().map((p) => p.name)).toEqual(['drafts']);
  });

  it('keeps private on this device until sync is active, then asks to move it', async () => {
    const asked = answer('target');
    const sync = startEvolustrSync({ settleMs: 0, outbox: false });
    expect(sync.parts()).toContainEqual({
      name: 'kept',
      label: 'Kept settings (theme, page choices)',
      on: true,
    });
    expect((await writeKept('private', 'theme', { scheme: 'dark' })).success).toBe(true);
    expect(await syncedStore().all()).toEqual({});
    expect(JSON.parse(localStorage.getItem('stufftr:synced-setting:kept:theme') ?? 'null')).toEqual(
      { scheme: 'dark' }
    );

    await sync.turnOn();
    expect(sync.state().state).toBe('ready');
    expect(asked).toEqual([{ kind: 'move', target: 'private', reach: 'devices', count: 1 }]);
    expect(await syncedStore().get('kept:theme')).toEqual({ scheme: 'dark' });
    // While sync is active, kept settings sync (the part is on), without asking again
    await writeKept('private', 'genre', 'jazz');
    expect(await syncedStore().get('kept:genre')).toBe('jazz');
    expect(asked).toHaveLength(1);
  });

  it('"Only on this device" keeps them here and turns the part off', async () => {
    answer('device');
    const sync = startEvolustrSync({ settleMs: 0, outbox: false });
    await writeKept('private', 'theme', 'x');
    await sync.turnOn();
    expect(await syncedStore().all()).toEqual({});
    expect(sync.parts().find((p) => p.name === 'kept')?.on).toBe(false);
    expect(JSON.parse(localStorage.getItem('stufftr:setting:kept:theme') ?? 'null')).toBe('x');
    // The user can turn it on in the sync settings: they move then
    await sync.setPart('kept', true);
    expect(await syncedStore().get('kept:theme')).toBe('x');
  });

  it('without an answer they stay on this device for this page, and nothing is asked when none wait', async () => {
    const asked = answer(undefined);
    const sync = startEvolustrSync({ settleMs: 0, outbox: false });
    await writeKept('private', 'theme', 'x');
    await sync.turnOn();
    expect(asked).toHaveLength(1);
    expect(await syncedStore().all()).toEqual({});
    expect(sync.parts().find((p) => p.name === 'kept')?.on).toBe(true);

    localStorage.clear();
    const fresh = answer('target');
    await startEvolustrSync({ settleMs: 0, outbox: false }).turnOn();
    expect(fresh).toEqual([]);
  });
});
