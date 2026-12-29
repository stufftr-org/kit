import { describe, expect, it } from 'vitest';
import { dateOfText, dateText } from './dateText';

describe('a date as text (ADR-0030)', () => {
  const timed = { start: '2027-03-05T20:00', end: '2027-03-05T23:00', tzid: 'Europe/Prague' };

  it('writes dates people can read, and reads them back', () => {
    expect(dateText(timed)).toBe('2027-03-05 20:00 – 2027-03-05 23:00 (Europe/Prague)');
    expect(dateOfText(dateText(timed))).toEqual(timed);
    const days = { start: '2027-03-05', end: '2027-03-07' };
    expect(dateText(days)).toBe('2027-03-05 – 2027-03-07');
    expect(dateOfText(dateText(days))).toEqual(days);
  });

  it('takes the zone of the date it replaces, and unix seconds', () => {
    const { end: _, ...start } = timed;
    expect(dateOfText('2027-03-05 20:00', undefined, timed)).toEqual(start);
    expect(dateOfText('1804273200', undefined, timed)).toEqual(start);
  });

  it.each(['soon', '2027-13-05', '2027-03-05 20:00 (Moon/Base)', '2027-03-05 – later'])(
    'is none: %s',
    (text) => expect(dateOfText(text)).toBeUndefined()
  );
});
