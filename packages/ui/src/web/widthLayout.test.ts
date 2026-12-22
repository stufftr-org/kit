import { describe, expect, it } from 'vitest';
import { layoutOf } from './widthLayout';

describe('layouts by width (UI finding 6 on #691)', () => {
  it('is a phone below 40rem, a notebook below 64rem, else wide', () => {
    expect([30, 40, 63, 64, 90].map((rems) => layoutOf(rems))).toEqual([
      'phone',
      'notebook',
      'notebook',
      'wide',
      'wide',
    ]);
  });

  it('takes steps of its own, e.g. a panel narrower than the page', () => {
    const steps = { phone: 24, wide: 40 };
    expect([20, 30, 45].map((rems) => layoutOf(rems, steps))).toEqual([
      'phone',
      'notebook',
      'wide',
    ]);
  });
});
