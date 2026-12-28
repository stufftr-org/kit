import { describe, expect, it } from 'vitest';
import { importUrl, parseImportSettings } from './importKept';

const CALENDAR = `31924:${'a'.repeat(64)}:techno`;

describe('importUrl', () => {
  it('takes https and webcal links only', () => {
    expect(importUrl(' webcal://x.example/a.ics?key=1 ')).toBe('https://x.example/a.ics?key=1');
    expect(importUrl('https://x.example/a.ics')).toBe('https://x.example/a.ics');
    expect(importUrl('http://x.example/a.ics')).toBeUndefined();
    expect(importUrl('javascript:alert(1)')).toBeUndefined();
  });
});

describe('parseImportSettings', () => {
  it('keeps what is valid of anything kept', () => {
    expect(parseImportSettings(undefined)).toEqual({ links: [], actions: [], skipped: [] });
    expect(
      parseImportSettings({
        links: [
          { id: '1', name: 'Facebook', url: 'https://x.example/a.ics' },
          { id: '2', name: 'Bad', url: 'javascript:alert(1)' },
        ],
        actions: [
          { id: '1', name: 'Techno', calendars: [CALENDAR, 'x'], answer: 'tentative' },
          { id: '2', name: 'Plain', calendars: [], answer: 'perhaps' },
        ],
        skipped: ['a', 1],
      })
    ).toEqual({
      links: [{ id: '1', name: 'Facebook', url: 'https://x.example/a.ics' }],
      actions: [
        { id: '1', name: 'Techno', calendars: [CALENDAR], answer: 'tentative' },
        { id: '2', name: 'Plain', calendars: [] },
      ],
      skipped: ['a'],
    });
  });
});
