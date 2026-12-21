import { describe, expect, it } from 'vitest';
import { isEmptyValue } from './values';

describe('an empty value', () => {
  it('is undefined, null, an empty string or an empty list; 0, false and {} are values', () => {
    expect([undefined, null, '', []].every(isEmptyValue)).toBe(true);
    expect([0, false, 'x', ['x'], {}, ' '].some(isEmptyValue)).toBe(false);
  });
});
