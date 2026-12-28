import { describe, expect, it } from 'vitest';
import { movePaysOff } from './epoch';

describe('moving to the next epoch (#1022)', () => {
  it('pays off once more than half of it is old changes', () => {
    expect(movePaysOff(100_000, 5_000)).toBe(true);
    // Nearly all of it is there now: the next one would be as big at once
    expect(movePaysOff(110_000, 100_000)).toBe(false);
    expect(movePaysOff(210_000, 100_000)).toBe(true);
  });
});
