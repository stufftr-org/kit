import { describe, expect, it } from 'vitest';
import type { Dashboard } from './dashboard';
import {
  boundInput,
  isVisible,
  MAX_PROPAGATION,
  type Propagation,
  propagated,
  startState,
  withValue,
} from './dashboardState';

const dashboard: Dashboard = {
  id: 'x',
  version: '1',
  state: { genre: { type: 'string', default: 'punk' }, tags: { type: 'array' } },
  root: { component: 'a' },
};

describe('state', () => {
  it('starts with the defaults', () => expect(startState(dashboard)).toEqual({ genre: 'punk' }));

  it('sets values that fit, and stays the same object otherwise', () => {
    const state = startState(dashboard);
    expect(withValue(dashboard, state, 'genre', 'ska')).toEqual({ genre: 'ska' });
    expect(withValue(dashboard, state, 'genre', 'punk')).toBe(state);
    expect(withValue(dashboard, state, 'genre', 3)).toBe(state);
    expect(withValue(dashboard, state, 'other', 'x')).toBe(state);
    expect(withValue(dashboard, state, '__proto__', 'x')).toBe(state);
    const tagged = withValue(dashboard, state, 'tags', ['a']);
    expect(withValue(dashboard, tagged, 'tags', ['a'])).toBe(tagged);
  });

  it('unsets a key on an empty value', () => {
    const state = startState(dashboard);
    for (const empty of ['', [], null, undefined]) {
      expect(withValue(dashboard, state, 'genre', empty)).toEqual({});
    }
  });
});

describe('boundInput', () => {
  it('follows the state at any depth and leaves out what is unset', () => {
    const input = { kinds: [1], tags: { t: { $bind: 'genre' } }, x: { $bind: 'tags' } };
    const node = { component: 'a', input };
    expect(boundInput(node, { genre: 'punk' })).toEqual({ kinds: [1], tags: { t: 'punk' } });
    expect(boundInput(node, {})).toEqual({ kinds: [1], tags: {} });
  });
});

describe('isVisible', () => {
  const context = { screen: { width: 390, height: 800 }, user: {} };
  const shown = (visible: unknown, state = {}) =>
    isVisible({ component: 'a', visible } as never, state, context);
  it('reads state, screen and user', () => {
    expect(shown(undefined)).toBe(true);
    expect(shown({ '<': [{ var: 'screen.width' }, 700] })).toBe(true);
    expect(shown({ '==': [{ var: 'state.genre' }, 'punk'] }, { genre: 'ska' })).toBe(false);
    expect(shown({ '!!': [{ var: 'user.pubkey' }] })).toBe(false);
  });
});

describe('propagated', () => {
  it('stops a loop, not slow changes', () => {
    const run = (gap: number) => {
      let last: Propagation | undefined;
      for (let i = 0; i < MAX_PROPAGATION * 2; i++) {
        last = propagated(last, i * gap);
        if (!last) return i;
      }
      return -1;
    };
    expect(run(1)).toBe(MAX_PROPAGATION);
    expect(run(100)).toBe(-1);
  });
});
