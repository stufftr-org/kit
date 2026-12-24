import { describe, expect, it } from 'vitest';
import { PRIVATE_STATE, readPaths, readsPrivate } from './privateState';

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
