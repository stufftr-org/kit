import { describe, expect, it } from 'vitest';
import { combineIssues, type RowIssues } from './rowIssues';

describe('issues of the fields in a group’s rows (#705 review)', () => {
  it('one row clearing its issues leaves the other row’s', () => {
    const byInput = new Map<EventTarget, RowIssues>();
    const row1 = new EventTarget();
    const row2 = new EventTarget();
    expect(combineIssues(byInput, row1, { errors: ['Too long'] })).toEqual({
      errors: ['Too long'],
      warnings: [],
    });
    expect(combineIssues(byInput, row2, { errors: [], warnings: [] })).toEqual({
      errors: ['Too long'],
      warnings: [],
    });
    expect(combineIssues(byInput, row1, { errors: [] })).toEqual({ errors: [], warnings: [] });
  });
});
