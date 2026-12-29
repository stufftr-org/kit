// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  asStoreChoices,
  chooseStore,
  onStoreChoicesChange,
  readStoreChoices,
  setStoreAccount,
} from './storeChoices';
import { presetChoices, presetOf } from './storePreset';
import {
  goesToDevices,
  maxPlaceOf,
  placesOf,
  type RegisteredStores,
  refOfSetting,
  registerStores,
  setStorePresets,
} from './storeRegistry';
import { chooseOwnPlace, chooseSharing, followAbove, storeGroups } from './storeSettings';

const HERE = { write: ['device'], read: ['device'] } as const;
const NOTES: RegisteredStores = {
  id: 'notes',
  label: 'Notes',
  stores: {
    path: 'notes/${book}',
    data: {
      text: { label: 'Text', default: 'private', max: 'private', merge: 'newest', text: true },
      seen: { label: 'Seen', default: 'private', max: 'community', merge: 'highest', by: 'member' },
      open: { label: 'Open', default: 'device', max: 'device', merge: 'newest' },
    },
  },
  setting: (name) => (name.startsWith('note:') ? { path: 'notes', data: 'text' } : undefined),
};
const text = (book?: string) => ({ path: book ? `notes/${book}` : 'notes', data: 'text' });
const seen = (book?: string) => ({ ...text(book), data: 'seen' });

const stops: (() => void)[] = [];
const register = () => stops.push(registerStores(NOTES));
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  setStorePresets({});
  localStorage.clear();
  setStoreAccount('');
  localStorage.clear();
});

describe('where data is kept (#923)', () => {
  it('goes by the user’s choice, then the preset, then the default; the nearest path wins', () => {
    expect(placesOf(text())).toEqual(HERE);
    register();
    expect(goesToDevices(text('a'))).toBe(true);
    setStorePresets({ notes: { text: { default: 'device' } } });
    expect(goesToDevices(text('a'))).toBe(false);
    chooseOwnPlace(text(), 'private');
    chooseOwnPlace(text('b'), 'device');
    expect(goesToDevices(text('a'))).toBe(true);
    expect(goesToDevices(text('b'))).toBe(false);
    expect(refOfSetting('note:1')).toEqual(text());
  });

  it('never passes the limit, which an app may only lower', () => {
    register();
    chooseStore(text(), { write: ['nostr', 'private'], read: ['private'] });
    expect(placesOf(text()).write).toEqual(['private']);
    setStorePresets({ notes: { text: { max: 'device' }, open: { max: 'nostr' } } });
    expect(maxPlaceOf({ path: 'notes', data: 'open' })).toBe('device');
    expect(placesOf(text())).toEqual(HERE);
  });

  it('is each account’s own; what was chosen before signing in is the first one’s', () => {
    chooseStore(text(), HERE);
    setStoreAccount('alice');
    expect(readStoreChoices()).toEqual({ notes: { text: HERE } });
    let changes = 0;
    stops.push(onStoreChoicesChange(() => changes++));
    setStoreAccount('bob');
    expect([readStoreChoices(), changes]).toEqual([{}, 1]);
    setStoreAccount('alice');
    expect(readStoreChoices()).toEqual({ notes: { text: HERE } });
  });

  it('leaves out what isn’t a choice', () => {
    expect(
      asStoreChoices({ a: { x: HERE, y: { write: ['moon'], read: [] }, z: 1 }, b: 'no' })
    ).toEqual({ a: { x: HERE } });
    expect(asStoreChoices('no')).toBeUndefined();
  });
});

describe('the user’s settings of it', () => {
  it('list what can leave this device, with what is set apart below', () => {
    register();
    chooseOwnPlace(text('b'), 'device');
    const [group] = storeGroups();
    expect(group?.rows.map(({ ref, apart }) => [ref.data, apart])).toEqual([
      ['text', 1],
      ['seen', 0],
    ]);
    expect(storeGroups('notes/b')[0]?.rows[0]?.places).toEqual(HERE);
    expect(storeGroups('other')).toEqual([]);
    followAbove(text());
    expect(goesToDevices(text('b'))).toBe(true);
  });

  it('share and see others’ apart, and the own copy stays where it is', () => {
    register();
    chooseSharing(seen('a'), 'read', true);
    expect(placesOf(seen('a'))).toEqual({ write: ['private'], read: ['private', 'community'] });
    chooseSharing(seen('a'), 'write', true);
    chooseOwnPlace(seen('a'), 'device');
    expect([...placesOf(seen('a')).write].sort()).toEqual(['community', 'device']);
  });

  it('leave out what isn’t there, and show what an admin shares until the user says no', () => {
    stops.push(
      registerStores({
        ...NOTES,
        applies: ({ path, data }) => data !== 'text' || path === 'notes',
        shared: ({ path }) => path === 'notes/a',
      })
    );
    expect(storeGroups('notes/a')[0]?.rows.map(({ ref }) => ref.data)).toEqual(['seen']);
    expect(placesOf(seen('a')).write).toEqual(['private', 'community']);
    expect(placesOf(seen('b')).write).toEqual(['private']);
    chooseSharing(seen('a'), 'write', false);
    expect(placesOf(seen('a'))).toEqual({ write: ['private'], read: ['private', 'community'] });
  });

  it('have presets, which neither start nor end sharing', () => {
    register();
    chooseSharing(seen('a'), 'write', true);
    const except = presetChoices('exceptTexts', [NOTES], readStoreChoices());
    expect(except.notes).toEqual({
      text: HERE,
      seen: { write: ['private'], read: ['private'] },
    });
    expect(except['notes/a']?.seen?.write).toContain('community');
    expect(presetOf(except, [NOTES])).toBe('exceptTexts');
    expect(presetOf(presetChoices('nothing', [NOTES], except), [NOTES])).toBe('nothing');
    expect(presetOf({}, [NOTES])).toBeUndefined();
  });
});
