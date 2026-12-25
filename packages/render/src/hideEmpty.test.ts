import { isEmptyValue } from '@stufftr/core/helpers/values';
import { describe, expect, it } from 'vitest';
import { hidesEmptyField } from './hideEmpty';

describe('empty fields in view mode (hideEmpty, Q13 on #698)', () => {
  it('are none, an empty text or an empty list', () => {
    expect([undefined, null, '', []].every(isEmptyValue)).toBe(true);
    expect([0, false, 'x', ['x'], {}].some(isEmptyValue)).toBe(false);
  });

  it('are left out in view mode unless a post around them turns it off', () => {
    expect(hidesEmptyField('view', '', [undefined])).toBe(true);
    expect(hidesEmptyField('view', '', [true, false])).toBe(false);
    expect(hidesEmptyField('view', 'x', [true])).toBe(false);
    expect(hidesEmptyField('compose', '', [true])).toBe(false);
  });
});
