import { describe, expect, it } from 'vitest';
import { ruleCheck } from './post';

describe('the rule check', () => {
  const rule = ruleCheck({
    rules: [{ id: 'high', check: { '>': [{ var: 'rating' }, 2] } }],
    constants: {},
  });

  it('holds when the post’s rule holds for its values', () => {
    expect(rule('x', { name: 'high', values: { rating: 3 } })).toBe(true);
    expect(rule('x', { name: 'high', values: { rating: 1 } })).toBe(false);
  });

  it('checks also a field without a value (a rule is post-wide), and passes an unknown rule', () => {
    expect(rule('', { name: 'high', values: { rating: 1 } })).toBe(false);
    expect(rule('x', { name: 'nope', values: {} })).toBe(true);
  });
});
