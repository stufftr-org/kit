import { describe, expect, it } from 'vitest';
import { CALENDAR_EVENT_MANIFEST } from './calendarManifest';
import { publishesCalendarEvents } from './calendars';

describe('calendars', () => {
  it('knows manifests that publish calendar events', () => {
    expect(publishesCalendarEvents(CALENDAR_EVENT_MANIFEST)).toBe(true);
    expect(publishesCalendarEvents({ ...CALENDAR_EVENT_MANIFEST, fields: [] })).toBe(false);
  });
});
