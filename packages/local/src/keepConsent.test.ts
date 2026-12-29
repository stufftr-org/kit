// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEVICE_KEEPER, type Keeper, readKept, registerKeeper, writeKept } from './keep';
import { clearKeepChoices, keepChoiceOf, keepChoices } from './keepChoices';
import { type KeepRequest, keepPlace, keepPlaces } from './keepConsent';
import {
  type KeepQuestion,
  type KeepReply,
  type KeepValueQuestion,
  setKeepPrompt,
} from './keepQuestion';
import { availableKeepTarget, communityTarget, keepReach } from './keepTargets';
import {
  readKeptValue,
  setKeepChoice,
  shareKept,
  watchKeptValue,
  writeKeptValue,
} from './keptValues';
import { registerSharedSetting, sharedSettingOf, sharedSettings } from './sharedSettings';
import { chooseStore, saveStoreChoices } from './storeChoices';
import {
  readKeptTheme,
  registerThemeSettings,
  shareKeptTheme,
  themeFromSettings,
  themeSettings,
} from './themeKeep';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  clearKeepChoices();
  localStorage.clear();
});

/** A keeper in memory, recording what was written */
function memoryKeeper(extra: Partial<Keeper> = {}) {
  const values = new Map<string, unknown>();
  const writes: Record<string, unknown>[] = [];
  const keeper: Keeper = {
    read: async (key) => ({ success: true, data: values.get(key) }),
    write: async (key, value) => {
      writes.push({ [key]: value });
      values.set(key, value);
      return { success: true, data: undefined };
    },
    ...extra,
  };
  return { keeper, values, writes };
}

/** A value asked about (a consent's values one by one) */
type Asked = KeepValueQuestion & { kind: 'consent' };

/** A prompt that answers `answer` and records what it was asked, and the questions */
function prompt(answer: KeepReply | undefined, questions: KeepQuestion[] = []) {
  const asked: Asked[] = [];
  stops.push(
    setKeepPrompt(async (question) => {
      questions.push(question);
      asked.push(...question.values.map((value) => ({ kind: 'consent' as const, ...value })));
      return answer;
    })
  );
  return asked;
}

describe('keepConsent', () => {
  it('asks once per page: about every value it keeps outside this device, each answered (#713)', async () => {
    const { keeper, values } = memoryKeeper();
    stops.push(registerKeeper('my-app', keeper));
    const questions: KeepQuestion[] = [];
    prompt({ 'p#/a': 'target', 'p#/b': 'device' }, questions);
    const all = [
      { target: 'my-app', key: 'p#/a', label: 'A' },
      { target: 'my-app', key: 'p#/b', label: 'B' },
      { target: 'device', key: 'p#/c', label: 'C' },
    ];
    const places = await keepPlaces([all[0] as KeepRequest], { label: 'Page', alongside: all });
    expect(places).toEqual({ 'p#/a': 'my-app' });
    expect(questions).toEqual([
      {
        kind: 'consent',
        label: 'Page',
        values: [
          { key: 'p#/a', target: 'my-app', reach: 'app', label: 'A' },
          { key: 'p#/b', target: 'my-app', reach: 'app', label: 'B' },
        ],
      },
    ]);
    // The other value's answer was kept: writing it asks nothing
    expect(await writeKeptValue('my-app', 'p#/b', 1)).toEqual({ success: true, data: 'device' });
    expect(values.size).toBe(0);
    // A value added later asks only about itself
    await keepPlaces([{ target: 'my-app', key: 'p#/d' }], { alongside: all });
    expect(questions[1]).toMatchObject({ values: [{ key: 'p#/d' }] });
    expect(questions).toHaveLength(2);
  });

  it('asks once before a value first leaves the device, and keeps the choice', async () => {
    const { keeper, values } = memoryKeeper();
    stops.push(registerKeeper('my-app', keeper));
    const asked = prompt('target');
    const first = await writeKeptValue('my-app', 'page#/genre', 'jazz', { label: 'Genre' });
    expect(first).toEqual({ success: true, data: 'my-app' });
    await writeKeptValue('my-app', 'page#/genre', 'blues');
    expect(asked).toEqual([
      {
        kind: 'consent',
        key: 'page#/genre',
        target: 'my-app',
        reach: 'app',
        label: 'Genre',
      },
    ]);
    expect(values.get('page#/genre')).toBe('blues');
    expect(keepChoiceOf('page#/genre')).toMatchObject({ target: 'my-app', keep: 'target' });
  });

  it('asks one question for writes made while it waits', async () => {
    stops.push(registerKeeper('my-app', memoryKeeper().keeper));
    const asked = prompt('target');
    await Promise.all([keepPlace('my-app', 'k'), keepPlace('my-app', 'k')]);
    expect(asked).toHaveLength(1);
  });

  it('keeps a value on the user’s devices without asking, and they can change it', async () => {
    const { keeper, values } = memoryKeeper();
    stops.push(registerKeeper('private', keeper));
    const asked = prompt('target');
    await writeKeptValue('private', 'page#/genre', 'jazz', { label: 'Genre' });
    expect(asked).toEqual([]);
    expect(values.get('page#/genre')).toBe('jazz');
    expect(keepChoices()).toMatchObject([{ label: 'Genre', keep: 'target' }]);
    expect((await setKeepChoice('page#/genre', 'device')).success).toBe(true);
    await writeKeptValue('private', 'page#/genre', 'blues');
    expect(values.get('page#/genre')).toBe('jazz');
    expect(await readKeptValue('private', 'page#/genre')).toMatchObject({ data: 'blues' });
  });

  it('follows the choice for all pages in the one list (ADR-0033)', async () => {
    stops.push(registerKeeper('private', memoryKeeper().keeper));
    chooseStore({ path: 'pages', data: 'kept' }, { write: ['device'], read: ['device'] });
    expect(await keepPlace('private', 'k')).toBe('device');
    saveStoreChoices({});
  });

  it('keeps it on this device when the user says so', async () => {
    const { keeper, values } = memoryKeeper();
    stops.push(registerKeeper('nostr', keeper));
    const asked = prompt('device');
    const written = await writeKeptValue('nostr', 'k', 1, { explicit: true });
    expect(written).toEqual({ success: true, data: 'device' });
    expect(asked[0]).toMatchObject({ reach: 'apps' });
    expect(values.size).toBe(0);
    expect(await readKept('device', 'k')).toEqual({ success: true, data: 1 });
    expect(await readKeptValue('nostr', 'k')).toEqual({ success: true, data: 1 });
  });

  it('keeps it on this device without a prompt, and asks again later', async () => {
    const { keeper, values } = memoryKeeper();
    stops.push(registerKeeper('my-app', keeper));
    expect((await writeKeptValue('my-app', 'k', 1)).success).toBe(true);
    expect(values.size).toBe(0);
    expect(keepChoices()).toEqual([]);
    clearKeepChoices();
    const asked = prompt(undefined);
    expect(await keepPlace('my-app', 'k')).toBe('device');
    expect(asked).toHaveLength(1);
  });

  it('never asks for local, and keeps community on this device without a private space', async () => {
    const asked = prompt('target');
    expect(await keepPlace('device', 'k')).toBe('device');
    expect(availableKeepTarget('community')).toBe('device');
    expect(await keepPlace('community', 'k')).toBe('device');
    expect(asked).toEqual([]);
    expect(keepReach('community')).toBe('community');
    expect(keepReach('my-backend')).toBe('app');
  });

  it('keeps community in the private space while sync runs (its fallback)', async () => {
    const { keeper, values } = memoryKeeper();
    stops.push(registerKeeper('private', keeper));
    expect(availableKeepTarget('community')).toBe('private');
    const written = await writeKeptValue('community', 'page#/genre', 'jazz');
    expect(written).toEqual({ success: true, data: 'private' });
    expect(values.get('page#/genre')).toBe('jazz');
    expect(await readKeptValue('community', 'page#/genre')).toEqual({
      success: true,
      data: 'jazz',
    });
  });

  it('uses a community space once one keeps values', async () => {
    stops.push(registerKeeper('private', memoryKeeper().keeper));
    stops.push(registerKeeper('community', memoryKeeper().keeper));
    expect(availableKeepTarget('community')).toBe('community');
    expect(availableKeepTarget('my-backend')).toBe('device');
  });

  it('keeps in the group space the page runs in, naming the group; without it, falls back (#713)', async () => {
    const { keeper: privateKeeper } = memoryKeeper();
    stops.push(registerKeeper('private', privateKeeper));
    const target = communityTarget('group-1');
    expect(target).toBe('community:group-1');
    // That space isn't open here: as community
    expect(availableKeepTarget(target)).toBe('private');
    const { keeper, values } = memoryKeeper({ reach: 'community', group: 'Jazz club' });
    stops.push(registerKeeper(target, keeper));
    expect(availableKeepTarget(target)).toBe(target);
    expect(keepReach(target)).toBe('community');
    const asked = prompt('target');
    const written = await writeKeptValue(target, 'page#/genre', 'bebop', { label: 'Genre' });
    expect(written).toEqual({ success: true, data: target });
    expect(asked).toEqual([
      {
        kind: 'consent',
        key: 'page#/genre',
        target,
        reach: 'community',
        group: 'Jazz club',
        label: 'Genre',
      },
    ]);
    expect(values.get('page#/genre')).toBe('bebop');
    expect(keepChoiceOf('page#/genre')).toMatchObject({ target, group: 'Jazz club' });
  });

  it('never writes a page’s value to the settings all apps share', async () => {
    const { keeper, writes } = memoryKeeper({ explicit: true, shared: true });
    stops.push(registerKeeper('nostr', keeper));
    const asked = prompt('target');
    const written = await writeKeptValue('nostr', 'page#/genre', 'jazz', { explicit: true });
    expect(written).toEqual({ success: true, data: 'device' });
    expect(writes).toEqual([]);
    expect(asked).toEqual([]);
    const shared = await shareKept('nostr', 'k', { '30078:abc:page#/genre': 'jazz' });
    expect(shared.success).toBe(false);
    expect(writes).toEqual([]);
  });

  it('writes only keys a component registered to the shared settings (Q31 on #713)', async () => {
    const { keeper, writes } = memoryKeeper({ explicit: true, shared: true });
    stops.push(registerKeeper('nostr', keeper));
    const asked = prompt('target');
    // Shaped like a component's key, but nobody registered it: refused, nothing asked or written
    const unregistered = await shareKept('nostr', 'k', { 'x-app-zoom': 2 });
    expect(unregistered.success ? undefined : unregistered.error.message).toContain('x-app-zoom');
    expect(asked).toEqual([]);
    expect(writes).toEqual([]);
    // One registered and one not: the whole write is refused
    stops.push(registerSharedSetting('x-app-zoom', 'How far the page is zoomed'));
    expect((await shareKept('nostr', 'k', { 'x-app-zoom': 2, density: 'compact' })).success).toBe(
      false
    );
    expect(writes).toEqual([]);
    // Registered: asked once, with what it holds, and written
    expect(await shareKept('nostr', 'k', { 'x-app-zoom': 2 })).toEqual({
      success: true,
      data: 'nostr',
    });
    expect(writes).toEqual([{ 'x-app-zoom': 2 }]);
    expect(asked[0]).toMatchObject({
      settings: [{ key: 'x-app-zoom', description: 'How far the page is zoomed' }],
    });
  });

  it('registers and takes out shared settings', () => {
    const stop = registerSharedSetting('x-app-a', 'A');
    expect(sharedSettingOf('x-app-a')).toEqual({ key: 'x-app-a', description: 'A' });
    const again = registerSharedSetting('x-app-a', 'B');
    stop();
    expect(sharedSettingOf('x-app-a')?.description).toBe('B');
    again();
    expect(sharedSettingOf('x-app-a')).toBeUndefined();
    const theme = registerThemeSettings({ schemeSetting: 'Scheme' });
    expect(sharedSettings().map((s) => [s.key, s.description])).toEqual([
      ['theme', 'Scheme'],
      ['x-stufftr-theme', expect.stringContaining('Your theme')],
    ]);
    theme();
    expect(sharedSettings()).toEqual([]);
  });

  it('writes an explicit target only on the user’s action', async () => {
    const { keeper, writes } = memoryKeeper({ explicit: true });
    stops.push(registerKeeper('nostr', keeper));
    const asked = prompt('target');
    expect(await writeKeptValue('nostr', 'k', 1)).toEqual({ success: true, data: 'device' });
    expect(asked).toEqual([]);
    expect(writes).toEqual([]);
    expect(await shareKept('nostr', 'k', { 'x-app-k': 1 })).toEqual({
      success: true,
      data: 'nostr',
    });
    expect(writes).toEqual([{ 'x-app-k': 1 }]);
    expect(asked).toHaveLength(1);
  });

  it('asks again on "Use for all apps" after the question was closed; automatic writes don’t', async () => {
    const { keeper } = memoryKeeper({ explicit: true });
    stops.push(registerKeeper('nostr', keeper));
    const asked = prompt(undefined);
    expect(await shareKept('nostr', 'k', { 'x-app-k': 1 })).toEqual({
      success: true,
      data: 'device',
    });
    expect(await keepPlace('nostr', 'k')).toBe('device');
    expect(asked).toHaveLength(1);
    await shareKept('nostr', 'k', { 'x-app-k': 1 });
    expect(asked).toHaveLength(2);
  });

  it('moves nothing when the choice for shared settings changes: their keys are the settings’', async () => {
    const { keeper, writes } = memoryKeeper({ shared: true, explicit: true });
    stops.push(registerKeeper('nostr', keeper));
    stops.push(registerSharedSetting('x-app-k', 'K'));
    prompt('target');
    await shareKept('nostr', 'theme', { 'x-app-k': 1 });
    expect((await setKeepChoice('theme', 'device')).success).toBe(true);
    expect(await readKept('device', 'theme')).toEqual({ success: true, data: undefined });
    expect(writes).toEqual([{ 'x-app-k': 1 }]);
  });

  it('moves the value when the user changes their choice', async () => {
    const { keeper, values } = memoryKeeper();
    stops.push(registerKeeper('private', keeper));
    prompt('target');
    await writeKeptValue('private', 'k', 'v', { label: 'Mine' });
    expect((await setKeepChoice('k', 'device')).success).toBe(true);
    expect(await readKept('device', 'k')).toEqual({ success: true, data: 'v' });
    expect(await keepPlace('private', 'k')).toBe('device');
    values.clear();
    expect((await setKeepChoice('k', 'target')).success).toBe(true);
    expect(values.get('k')).toBe('v');
    expect(keepChoices().map((c) => [c.label, c.keep])).toEqual([['Mine', 'target']]);
  });

  it('reads what was kept here before the user agreed', async () => {
    stops.push(registerKeeper('my-app', memoryKeeper().keeper));
    await writeKeptValue('my-app', 'k', 'here');
    expect(await readKeptValue('my-app', 'k')).toEqual({ success: true, data: 'here' });
  });
});

describe('themeKeep', () => {
  it('keeps the theme as the standard theme and x-stufftr-theme', () => {
    expect(themeSettings({ scheme: 'dark', roundness: 0 })).toEqual({
      theme: 'dark',
      'x-stufftr-theme': { scheme: 'dark', roundness: 0 },
    });
    expect(themeSettings({ scheme: 'auto' }).theme).toBe('system');
    expect(themeFromSettings(undefined, 'light')).toEqual({ scheme: 'light' });
    expect(themeFromSettings(undefined, 'system')).toEqual({ scheme: 'auto' });
    expect(themeFromSettings(undefined, 'nope')).toBeUndefined();
  });

  it('shares it in one write and reads the full theme, else the scheme', async () => {
    const { keeper, values, writes } = memoryKeeper({ explicit: true, shared: true });
    keeper.writeAll = async (all) => {
      writes.push({ ...all });
      for (const [key, value] of Object.entries(all)) values.set(key, value);
      return { success: true, data: undefined };
    };
    stops.push(registerKeeper('nostr', keeper));
    stops.push(registerThemeSettings());
    prompt('target');
    values.set('theme', 'dark');
    expect(await readKeptTheme('nostr', 'theme')).toEqual({
      success: true,
      data: { scheme: 'dark' },
    });
    await shareKeptTheme('nostr', 'theme', { roundness: 1 });
    expect(writes).toEqual([{ theme: 'system', 'x-stufftr-theme': { roundness: 1 } }]);
    expect(await readKeptTheme('nostr', 'theme')).toEqual({
      success: true,
      data: { roundness: 1 },
    });
  });
});

describe('with a full storage (review 6472229869, 7)', () => {
  it('counts an answer until the page closes, asks once, and reports the value not kept', async () => {
    const { keeper } = memoryKeeper();
    stops.push(registerKeeper('space:club', keeper));
    const questions: KeepQuestion[] = [];
    prompt('device', questions);
    const stored: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored[key] ?? null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
      removeItem: (key: string) => void delete stored[key],
      key: () => null,
      length: 0,
    });
    try {
      const first = await writeKeptValue('space:club', 'p#/a', 1);
      const second = await writeKeptValue('space:club', 'p#/a', 2);
      expect(questions).toHaveLength(1);
      expect(first.success).toBe(false);
      expect(second.success).toBe(false);
      expect(keepChoiceOf('p#/a')?.keep).toBe('device');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('a theme used for all apps (review 6472229869)', () => {
  it("drops this device's own copy, so later changes from other devices arrive", async () => {
    const { keeper, values } = memoryKeeper({ explicit: true, shared: true });
    stops.push(registerKeeper('nostr', keeper));
    stops.push(registerThemeSettings());
    prompt('target');
    await writeKept(DEVICE_KEEPER, 'theme', { roundness: 0 });
    expect(await readKeptTheme('nostr', 'theme')).toEqual({
      success: true,
      data: { roundness: 0 },
    });
    await shareKeptTheme('nostr', 'theme', { roundness: 1 });
    expect(await readKept(DEVICE_KEEPER, 'theme')).toEqual({ success: true, data: undefined });
    // Changed on another device
    values.set('x-stufftr-theme', { roundness: 2 });
    expect(await readKeptTheme('nostr', 'theme')).toEqual({
      success: true,
      data: { roundness: 2 },
    });
  });
});

describe('watchKeptValue (#691, 7973313764)', () => {
  it('follows the value in the place readKeptValue reads, through its keeper’s watch', () => {
    const watched: string[] = [];
    const keeper: Keeper = {
      read: async () => ({ success: true, data: undefined }),
      write: async () => ({ success: true, data: undefined }),
      watch: (key, onChange) => {
        watched.push(key);
        onChange();
        return () => watched.push(`stop ${key}`);
      },
    };
    stops.push(registerKeeper(communityTarget('g'), keeper));
    let told = 0;
    const stop = watchKeptValue(communityTarget('g'), 'p#/genre', () => {
      told += 1;
    });
    stop();
    expect(watched).toEqual(['p#/genre', 'stop p#/genre']);
    expect(told).toBe(1);
    // A place nothing keeps in here can't tell
    expect(() =>
      watchKeptValue(communityTarget('none'), 'p#/genre', () => undefined)()
    ).not.toThrow();
  });

  it('follows a changed choice: watched once shared, not while on this device (review 6471440531)', async () => {
    const { keeper: memory } = memoryKeeper();
    const watched: string[] = [];
    const keeper: Keeper = {
      ...memory,
      watch: (key) => {
        watched.push(key);
        return () => watched.push(`stop ${key}`);
      },
    };
    stops.push(registerKeeper(communityTarget('w'), keeper));
    prompt('device');
    await writeKeptValue(communityTarget('w'), 'p#/mood', 'calm');
    const stop = watchKeptValue(communityTarget('w'), 'p#/mood', () => undefined);
    expect(watched).toEqual([]);
    expect((await setKeepChoice('p#/mood', 'target')).success).toBe(true);
    expect(watched).toEqual(['p#/mood']);
    expect((await setKeepChoice('p#/mood', 'device')).success).toBe(true);
    expect(watched).toEqual(['p#/mood', 'stop p#/mood']);
    stop();
    expect(watched).toHaveLength(2);
  });
});
