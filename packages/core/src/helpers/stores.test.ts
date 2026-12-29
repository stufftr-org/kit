import { describe, expect, it } from 'vitest';
import { barePlaceholders, fillPlaceholders, writtenPlaceholders } from './placeholders';
import {
  choiceFor,
  isUnder,
  mayRead,
  mergeAll,
  type StoreData,
  storePath,
  storePlaces,
  storeRoot,
  storesProblems,
} from './stores';

const readAt: StoreData = {
  label: 'Read marks',
  default: 'private',
  max: 'community',
  merge: 'highest',
  by: 'member',
};
const ref = { path: 'chats/nip17/abc', data: 'readAt' };

describe('placeholders', () => {
  it('are read the same in templates and paths', () => {
    expect(barePlaceholders('${name} (Beer)')).toBe('{name} (Beer)');
    expect(writtenPlaceholders('${/post/a} ${b}')).toEqual(['/post/a', 'b']);
    expect(fillPlaceholders('{a}/{b.c}', (name) => name.toUpperCase())).toBe('A/B.C');
  });
});

describe('store paths', () => {
  it('fill in parameters, also with a slash in them', () => {
    const path = 'chats/${protocol}/${chat}';
    expect(storePath(path, { protocol: 'nip29', chat: "wss://r.example'g" })).toBe(
      "chats/nip29/wss%3A%2F%2Fr.example'g"
    );
    expect(storeRoot(path)).toBe('chats');
    expect(storeRoot('drafts')).toBe('drafts');
    expect(isUnder('chats/nip17', 'chats')).toBe(true);
    expect(isUnder('chatsX', 'chats')).toBe(false);
  });
});

describe('storePlaces', () => {
  it("is the component's default, then the app's preset, then the user's choice", () => {
    const presets = { chats: { readAt: { default: 'device' } } } as const;
    const choices = {
      chats: { readAt: { write: ['private'], read: ['private'] } },
      'chats/nip17/abc': {
        readAt: { write: ['private'], read: ['private', 'community'] },
      },
    } as const;
    expect(storePlaces(readAt, ref).write).toEqual(['private']);
    expect(storePlaces(readAt, ref, { presets }).write).toEqual(['device']);
    expect(storePlaces(readAt, ref, { presets, choices })).toEqual({
      write: ['private'],
      read: ['private', 'community'],
    });
    expect(choiceFor(choices, { ...ref, path: 'chats/nip17/other' })?.path).toBe('chats');
  });

  it('never goes beyond max: a preset lowers it and cannot raise it', () => {
    const shared = { write: ['private', 'community'], read: ['private', 'community'] } as const;
    const choices = { chats: { readAt: shared } };
    const lower = { chats: { readAt: { max: 'private' } } } as const;
    expect(storePlaces(readAt, ref, { choices, presets: lower }).write).toEqual(['private']);
    const raise = { chats: { readAt: { default: 'nostr', max: 'nostr' } } } as const;
    expect(storePlaces(readAt, ref, { presets: raise }).write).toEqual(['community']);
    const own = { chats: { readAt: { max: 'device' } } } as const;
    expect(storePlaces(readAt, ref, { choices, presets: own }).write).toEqual(['device']);
  });
});

describe('mergeAll', () => {
  it('keeps every item once, and what one copy deleted stays deleted', () => {
    const phone = { items: ['a', 'b'], removed: [] };
    const laptop = { items: ['a', 'c'], removed: ['b'] };
    const merged = { items: ['a', 'c'], removed: ['b'] };
    expect(mergeAll([phone, laptop], (id) => id)).toEqual(merged);
    expect(mergeAll([laptop, phone], (id) => id)).toEqual(merged);
  });
});

describe('contracts', () => {
  it('name who may read', () => {
    const spec = (readers?: string[]): StoreData => ({ ...readAt, ...(readers && { readers }) });
    expect(mayRead(spec(), 'manifest')).toBe(false);
    expect(mayRead(spec(['StrAppNav']), 'StrAppNav')).toBe(true);
    expect(mayRead(spec(['components']), 'manifest')).toBe(false);
    expect(mayRead(spec(['components']), 'StrMap')).toBe(true);
    expect(mayRead(spec(['components', 'manifest']), 'manifest')).toBe(true);
  });

  it('say what is wrong with them', () => {
    const data = {
      a: { ...readAt, default: 'nostr' },
      b: { ...readAt, max: 'direct' as never },
      c: { ...readAt, secret: true, readers: ['components'] },
    } as const;
    expect(storesProblems({ path: 'chats/${chat}', data })).toEqual([
      'a: `default` is beyond `max`',
      "b: `direct` isn't built yet",
      'c: a secret names its readers',
    ]);
    expect(storesProblems({ path: '${chat}', data: {} })).toHaveLength(1);
  });
});
