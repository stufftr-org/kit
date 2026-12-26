// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { downloadEventIcs } from './downloadIcs';

const fetchEventsAsIcs = vi.hoisted(() => vi.fn());
vi.mock('../icsRelays', () => ({ fetchEventsAsIcs }));

const address = `31923:${'a'.repeat(64)}:soul-slam`;

afterEach(() => vi.restoreAllMocks());

it('saves the event as a file named by its d-tag; nothing when no relay has it (#527)', async () => {
  const saved: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    saved.push(this.download);
  });
  fetchEventsAsIcs.mockResolvedValueOnce('BEGIN:VCALENDAR\r\nEND:VCALENDAR');
  expect(await downloadEventIcs(address)).toBe(false);
  expect(saved).toEqual([]);
  fetchEventsAsIcs.mockResolvedValueOnce('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nEND:VEVENT');
  expect(await downloadEventIcs(address, ['wss://r.example'])).toBe(true);
  expect(saved).toEqual(['soul-slam.ics']);
  expect(fetchEventsAsIcs).toHaveBeenLastCalledWith([address], { relays: ['wss://r.example'] });
});
