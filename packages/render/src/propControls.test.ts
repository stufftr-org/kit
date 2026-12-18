import { describe, expect, it } from 'vitest';
import { controlKind, controlText, parseControl } from './propControls';

describe('a prop’s control in a composer (#697)', () => {
  it('follows the contract, and the value without one', () => {
    expect(controlKind({ enum: ['list', 'month'] }, 'list')).toBe('choice');
    expect(controlKind({ type: 'string' }, undefined)).toBe('text');
    expect(controlKind({ anyOf: [{ type: 'integer' }, { type: 'object' }] }, 3)).toBe('number');
    expect(controlKind({ type: 'boolean' }, true)).toBe('checkbox');
    expect(controlKind({ type: 'array' }, ['a'])).toBe('json');
    // Bound to state: JSON whatever the contract
    expect(controlKind({ type: 'string' }, { $state: '/topic' })).toBe('json');
    expect(controlKind({}, 'Rating')).toBe('text');
    expect(controlKind({}, undefined)).toBe('json');
  });

  it('reads what was typed back', () => {
    expect(parseControl('number', '20')).toEqual({ success: true, data: 20 });
    expect(parseControl('number', 'x')).toMatchObject({ success: false });
    expect(parseControl('text', '')).toEqual({ success: true, data: undefined });
    expect(parseControl('checkbox', '', false)).toEqual({ success: true, data: undefined });
    expect(parseControl('json', '{"a":1}')).toEqual({ success: true, data: { a: 1 } });
    expect(parseControl('json', '{')).toMatchObject({ success: false });
    expect(controlText('json', { a: 1 })).toBe('{\n  "a": 1\n}');
  });
});
