import { describe, expect, it, vi } from 'vitest';
import { createRegistry } from './registry';

interface Item {
  id: string;
  name?: string;
  load?: () => Promise<unknown>;
}

describe('createRegistry', () => {
  it('lets a later registration win, and undoing it brings the earlier one back', () => {
    const registry = createRegistry<Item>();
    registry.register({ id: 'a', name: 'package' });
    const undo = registry.register({ id: 'a', name: 'app' });
    expect(registry.get('a')?.name).toBe('app');
    undo();
    expect(registry.get('a')?.name).toBe('package');
  });

  it('lists the current item of every id, in order; `first` puts one in front', () => {
    const registry = createRegistry<Item>();
    registry.register({ id: 'a' });
    registry.register({ id: 'b' });
    registry.register({ id: 'a', name: 'newer' });
    registry.register({ id: 'c' }, { first: true });
    expect(registry.list().map((i) => [i.id, i.name])).toEqual([
      ['c', undefined],
      ['a', 'newer'],
      ['b', undefined],
    ]);
  });

  it('removes an id from the list once its last registration is undone', () => {
    const registry = createRegistry<Item>();
    const undo = registry.register({ id: 'a' });
    undo();
    undo();
    expect(registry.get('a')).toBeUndefined();
    expect(registry.list()).toEqual([]);
  });

  it("runs a stub's load once, and answers with what it registered", async () => {
    const registry = createRegistry<Item>();
    const load = vi.fn(async () => {
      registry.register({ id: 'stars', name: 'full' });
    });
    registry.register({ id: 'stars', load });
    const [first, second] = await Promise.all([registry.load('stars'), registry.load('stars')]);
    expect(first?.name).toBe('full');
    expect(second?.name).toBe('full');
    expect(await registry.load('stars')).toMatchObject({ name: 'full' });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tries a load that failed again', async () => {
    const { register, load } = createRegistry<Item>();
    let isOnline = false;
    register({
      id: 'a',
      name: 'stub',
      load: async () => {
        if (!isOnline) throw new Error('Offline');
        register({ id: 'a', name: 'full' });
      },
    });
    await expect(load('a')).rejects.toThrow('Offline');
    await expect(load('a')).rejects.toThrow('Offline');
    isOnline = true;
    expect((await load('a'))?.name).toBe('full');
  });

  it('loads a stub registered under an item without one (a main entry, then the stub)', async () => {
    const registry = createRegistry<Item>();
    registry.register({
      id: 'list',
      load: async () => registry.register({ id: 'list', name: 'ui' }),
    });
    registry.register({ id: 'list', name: 'data' });
    expect((await registry.load('list'))?.name).toBe('ui');
  });

  it('keeps a stub registered after the full item below it (#668)', async () => {
    const registry = createRegistry<Item>();
    // The full item's module is loaded already: the stub's load registers nothing again
    registry.register({ id: 'venue', name: 'full' });
    const load = vi.fn(async () => {});
    const undo = registry.register({ id: 'venue', load });
    expect(registry.get('venue')?.name).toBe('full');
    expect((await registry.load('venue'))?.name).toBe('full');
    undo();
    expect(registry.get('venue')?.name).toBe('full');
  });

  it('tells listeners about changes until they stop', () => {
    const registry = createRegistry<Item>();
    const listener = vi.fn();
    const stop = registry.onChange(listener);
    const undo = registry.register({ id: 'a' });
    undo();
    stop();
    registry.register({ id: 'b' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
