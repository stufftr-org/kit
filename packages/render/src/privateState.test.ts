import { describe, expect, it } from 'vitest';
import { PRIVATE_STATE, privateReads, readPaths, readsPrivate } from './privateState';

const t = (...parts: string[]) => ({ $template: parts.map((p) => `$\u007B${p}}`).join(' ') });

describe('privateState (review on #705)', () => {
  it('finds the paths an expression reads, without running it', () => {
    expect(readPaths({ $state: '/a' })).toEqual(['/a']);
    expect(readPaths([{ $bindState: '/b' }, 'x', 3])).toEqual(['/b']);
    expect(readPaths(t('/c', 'd'))).toEqual(['/c', '/d']);
    expect(readPaths(t('d'), '/list/0')).toEqual(['/d', '/list/0/d']);
    expect(readPaths({ $item: 'name' }, '/list/0')).toEqual(['/list/0/name']);
    expect(
      readPaths({ $cond: { $state: '/on', eq: true }, $then: { $state: '/x' }, $else: 1 })
    ).toEqual(['/on', '/x']);
    expect(readPaths({ $computed: 'join', args: { a: { $state: '/y' } } })).toEqual(['/y']);
  });

  it('counts a path around a private one as private: it holds it', () => {
    expect(readsPrivate({ $state: '/host' }, PRIVATE_STATE)).toBe(true);
    expect(readsPrivate({ $state: '/notes' }, [...PRIVATE_STATE, '/notes/a'])).toBe(true);
    expect(readsPrivate({ $state: '/host/mode' }, PRIVATE_STATE)).toBe(false);
    expect(readsPrivate({ $state: '/notes/b' }, [...PRIVATE_STATE, '/notes/a'])).toBe(false);
  });

  it('counts what it can’t tell as private', () => {
    expect(readsPrivate({ $item: 'name' }, PRIVATE_STATE)).toBe(true);
    expect(readsPrivate({ $directive: 'x' }, PRIVATE_STATE)).toBe(true);
    expect(readsPrivate({ $state: 7 }, PRIVATE_STATE)).toBe(true);
  });

  it('reads paths as json-render does', () => {
    expect(readsPrivate({ $state: 'post/content' }, PRIVATE_STATE)).toBe(true);
    expect(readsPrivate({ $state: '/p~0st' }, PRIVATE_STATE)).toBe(false);
    expect(readsPrivate({ $state: '/postal' }, PRIVATE_STATE)).toBe(false);
    expect(
      readsPrivate({ $item: 'x' }, PRIVATE_STATE, { item: {}, index: 0, basePath: '/post/l/0' })
    ).toBe(true);
    expect(
      readsPrivate({ $item: 'x' }, PRIVATE_STATE, { item: {}, index: 0, basePath: '/genres/0' })
    ).toBe(false);
  });
});

describe('privateReads', () => {
  const lookup = (type: string) =>
    ({ Menu: { private: ['chat'] }, Chat: { private: ['conversation'] } })[type] as never;
  const spec = {
    root: 'menu',
    elements: {
      menu: { type: 'Menu', props: { chat: { $bindState: '/chat' } } },
      chat: { type: 'Chat', props: { conversation: { $state: '/chat' } } },
      feed: { type: 'Feed', props: { tags: { t: { $state: '/chat' } }, limit: 3 } },
      copy: {
        type: 'Button',
        props: {},
        on: { press: { action: 'setState', params: { statePath: '/x', value: { $state: '/' } } } },
      },
    },
  } as never;

  it('names a component that takes what its contract keeps from it', () => {
    const chat = { stores: 'chat', label: 'The open chat', readers: ['Chat'] };
    const stored = (type: string) =>
      ({
        Menu: { private: ['chat'], stored: { chat } },
        Chat: { private: ['conversation'] },
        Other: { private: ['open'] },
      })[type] as never;
    const elements = {
      menu: { type: 'Menu', props: { chat: { $bindState: '/chat' } } },
      chat: { type: 'Chat', props: { conversation: { $bindState: '/chat' } } },
      other: { type: 'Other', props: { open: { $bindState: '/chat' } } },
    };
    expect(privateReads({ root: 'menu', elements } as never, stored)).toEqual([
      { at: '/elements/other/props/open', path: '/chat', by: 'Menu' },
    ]);
  });

  it('names what gets no more than `true`, and why', () => {
    expect(privateReads(spec, lookup)).toEqual([
      { at: '/elements/feed/props/tags', path: '/chat', by: 'Menu' },
      { at: '/elements/copy/on', path: '/chat', by: 'Menu' },
    ]);
  });
});
