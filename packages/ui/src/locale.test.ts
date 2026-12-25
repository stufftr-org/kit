import { afterEach, describe, expect, it, vi } from 'vitest';
import { dateToDay, dayToDate } from './calendarDate';
import { getLocale, onLocaleChange, setLocale } from './locale';

afterEach(() => setLocale(undefined));

describe('setLocale', () => {
  it('tells listeners about changes only', () => {
    const listener = vi.fn();
    const stop = onLocaleChange(listener);
    setLocale('pt-br');
    setLocale('pt-BR');
    expect(getLocale()).toBe('pt-BR');
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    setLocale('cs');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ignores what is no language tag', () => {
    setLocale('not a tag');
    expect(getLocale()).toBeUndefined();
  });
});

describe('calendar dates', () => {
  it('reads and writes a day without a time zone', () => {
    expect(dateToDay(dayToDate('2026-12-15'))).toBe('2026-12-15');
    expect(dateToDay(dayToDate('0099-01-02'))).toBe('0099-01-02');
  });

  it('refuses days that do not exist', () => {
    expect(dayToDate('2026-02-30')).toBeUndefined();
    expect(dayToDate('15.12.2026')).toBeUndefined();
    expect(dateToDay(null)).toBe('');
  });
});
