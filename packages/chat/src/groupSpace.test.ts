import { spaces } from '@stufftr/local/private';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Chat } from './chat';
import type { GroupKeys } from './groupKeys';

const keys = vi.hoisted(() => ({
  id: 'nip17:new',
  listeners: new Set<() => void>(),
}));
vi.mock('./groupKeys', () => ({
  groupKeys: (): Partial<GroupKeys> => ({
    ring: () => [],
    members: () => [],
    spaceId: () => keys.id,
    subscribe: (listener) => {
      keys.listeners.add(listener);
      return () => {
        keys.listeners.delete(listener);
      };
    },
    stop: () => undefined,
  }),
}));

import { groupSpace } from './groupSpace';

const ids = () => spaces().map((space) => space.id);
const rows = () => ({
  subscribe: () => () => undefined,
  load: async () => [],
  add: async () => {},
});

describe('a moved group’s space (review 6482859972)', () => {
  afterEach(() => {
    keys.id = 'nip17:new';
  });

  it('opened before its keys came, is found by its lasting id once they do', () => {
    const space = groupSpace({} as Chat, 'nip17:new', 'Hikers', rows as never);
    expect(ids()).toEqual(['nip17:new']);
    keys.id = 'nip17:old';
    for (const listener of keys.listeners) listener();
    expect(ids()).toEqual(['nip17:old']);
    space.stop();
    expect(ids()).toEqual([]);
    expect(keys.listeners.size).toBe(0);
  });
});
