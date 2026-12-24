import { addSpace, type GenerationSecret, spaces } from '@stufftr/local/private';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Chat } from './chat';
import type { GroupKeys } from './groupKeys';

const keys = vi.hoisted(() => ({
  id: 'nip17:new',
  ring: [] as GenerationSecret[],
  listeners: new Set<() => void>(),
  moved: true,
}));
const chat = { subscribe: () => () => undefined } as unknown as Chat;
vi.mock('./groupKeys', () => ({
  movedFrom: () => keys.moved,
  groupKeys: (): Partial<GroupKeys> => ({
    ring: () => keys.ring,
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
    keys.ring = [];
    keys.moved = true;
  });

  it('takes no id this device doesn’t see it moved from, though no store holds it', () => {
    keys.id = 'nip17:old';
    keys.moved = false;
    const stranger = groupSpace(chat, 'nip17:stranger', 'Stranger', rows as never);
    expect(ids()).toEqual(['nip17:stranger']);
    keys.moved = true;
    const real = groupSpace(chat, 'nip17:new', 'Hikers', rows as never);
    expect(real.id()).toBe('nip17:old');
    expect(spaces().find((s) => s.id === 'nip17:old')?.name).toBe('Hikers');
    stranger.stop();
    real.stop();
  });

  it('opened before its keys came, is found by its lasting id once they do', () => {
    const space = groupSpace(chat, 'nip17:new', 'Hikers', rows as never);
    expect(ids()).toEqual(['nip17:new']);
    keys.id = 'nip17:old';
    for (const listener of keys.listeners) listener();
    expect(ids()).toEqual(['nip17:old']);
    space.stop();
    expect(ids()).toEqual([]);
    expect(keys.listeners.size).toBe(0);
  });

  it('doesn’t take over a space another conversation holds without its keys (review on #705)', () => {
    const secret = (generation: number, value: string): GenerationSecret => ({
      generation,
      secret: value,
      createdAt: generation,
      id: value,
    });
    const held = {
      id: 'nip17:community',
      name: 'Community',
      store: {} as never,
      keys: { ring: () => [secret(1, 'a'), secret(2, 'b')] } as never,
    };
    const remove = addSpace(held);
    // A stranger's group names the community's id in its keys
    keys.id = 'nip17:community';
    keys.ring = [secret(1, 'x')];
    const space = groupSpace(chat, 'nip17:stranger', 'Stranger', rows as never);
    expect(spaces().find((s) => s.id === 'nip17:community')).toBe(held);
    expect(ids()).toContain('nip17:stranger');
    // A move carries the held ring, its newest secret included
    keys.ring = [secret(2, 'b'), secret(3, 'c')];
    for (const listener of keys.listeners) listener();
    expect(spaces().find((s) => s.id === 'nip17:community')?.name).toBe('Stranger');
    space.stop();
    remove();
  });
});
