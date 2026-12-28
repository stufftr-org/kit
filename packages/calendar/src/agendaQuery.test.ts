import { encodeGeohash } from '@stufftr/core/helpers/geohash';
import { describe, expect, it } from 'vitest';
import { agendaFilters, isInArea } from './agendaQuery';

const author = 'b'.repeat(64);
const window = { from: '2026-10-21', days: 1, tzid: 'UTC' };

describe('agendaFilters', () => {
  it("asks for calendar events with the window's day tags, an area and a genre", () => {
    expect(agendaFilters({ window, tagFilters: { '#g': ['u09t'], '#t': ['punk'] } })).toEqual([
      { kinds: [31922, 31923], limit: 500, '#g': ['u09t'], '#t': ['punk'], '#D': ['20747'] },
    ]);
  });

  it('asks for every cell around a place, not only the one it is in (#675, #118)', () => {
    // Prague, near the edge of its cell
    const near = encodeGeohash(50.0875, 14.4213, 6);
    const [filter] = agendaFilters({ window, near });
    const cells = filter?.['#g'] as string[];
    expect(cells).toContain(near.slice(0, 4));
    expect(cells.length).toBeGreaterThan(1);
    expect(cells.every((cell) => cell.length === 4)).toBe(true);
    const event = (geohash?: string) => ({ tags: geohash ? [['g', geohash]] : [] });
    const at = (lat: number, lon: number) => event(encodeGeohash(lat, lon, 6));
    // Říčany is 20 km away, Mělník 33 km
    expect(isInArea(at(49.9917, 14.6543), { near })).toBe(true);
    expect(isInArea(at(50.3505, 14.4741), { near })).toBe(false);
    expect(isInArea(at(50.3505, 14.4741), { near, radius: 40 })).toBe(true);
    // Only its city is known; no place; no area asked for
    expect(isInArea(event(near.slice(0, 4)), { near })).toBe(true);
    expect(isInArea(event('w4rq'), { near })).toBe(false);
    expect(isInArea(event(), { near })).toBe(false);
    expect(isInArea(event(), {})).toBe(true);
  });

  it('finds events that only name the place, as bridges write them (#675)', () => {
    const area = { near: encodeGeohash(52.517, 13.389, 6), nearName: 'Berlin' };
    const event = (...tags: string[][]) => ({ tags });
    const bridged = event(['location', 'OGH - ask a punk'], ['t', 'berlin'], ['t', 'punk']);
    expect(isInArea(bridged, area)).toBe(true);
    expect(isInArea(bridged, { near: area.near })).toBe(false);
    expect(isInArea(event(['location', 'Køpi, Köpenicker Str. 137, 10179 Berlin']), area)).toBe(
      true
    );
    expect(isInArea(event(['location', 'Berliner Str. 1, Hamburg']), area)).toBe(false);
    // Coordinates say more than a name
    expect(isInArea(event(['location', 'Berlin Bar'], ['g', 'u2fkbn']), area)).toBe(false);

    const [cells, topic, anywhere] = agendaFilters({ window, ...area });
    expect(cells?.['#g']).toContain('u33d');
    expect(topic).toMatchObject({ '#t': ['berlin'] });
    expect([topic?.['#g'], anywhere?.['#g'], anywhere?.['#t']]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    // With a genre: one `#t`, the names are read from the window's events
    const punk = agendaFilters({ window, ...area, tagFilters: { '#t': ['punk'] } });
    expect(punk.map((filter) => filter['#t'])).toEqual([['punk'], ['punk']]);
  });

  it("asks a calendar's events by address, whatever their tags", () => {
    const items = [`31922:${author}:fest`, `31923:${author}:talk`, `31923:${author}:meetup`];
    expect(agendaFilters({ window, calendarItems: items })).toEqual([
      { kinds: [31922], authors: [author], '#d': ['fest'] },
      { kinds: [31923], authors: [author], '#d': ['talk', 'meetup'] },
    ]);
    expect(agendaFilters({ window, calendarItems: [] })).toEqual([]);
  });
});
