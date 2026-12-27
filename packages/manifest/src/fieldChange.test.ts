import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import { applyFieldChange, type FieldParts, fieldChange } from './fieldChange';

const key = 'a'.repeat(64);
const page = (d: string) => `30818:${key}:${d}`;
const line = (d: string) => `Bands: nostr:${encodeNaddr(page(d))}`;
const event: DisplayableEvent = {
  id: 'e1',
  kind: 31923,
  pubkey: 'author',
  created_at: 1,
  tags: [
    ['d', 'x'],
    ['a', page('slayer')],
    ['x', 'kept'],
  ],
  content: `Two bands.\n${line('slayer')}`,
};
const bands = (...ds: string[]) => ds.map((d): [string, string] => ['a', page(d)]);
const parts = (...ds: string[]): FieldParts => ({
  tags: bands(...ds),
  lines: ds.map((d) => line(d)),
});

describe('changing one field of an event', () => {
  it("changes the field's tags and lines and keeps the rest", () => {
    expect(fieldChange(event, parts('slayer'), parts('slayer'))).toBeUndefined();
    const other = fieldChange(event, parts('slayer'), parts('kreator'));
    expect(other && applyFieldChange(event, other)).toEqual({
      ...event,
      tags: [
        ['d', 'x'],
        ['x', 'kept'],
        ['a', page('kreator')],
      ],
      content: `Two bands.\n${line('kreator')}`,
    });
  });

  it('gives all of them again in a new order, and a changed role', () => {
    const two: DisplayableEvent = { ...event, tags: bands('slayer', 'kreator'), content: '' };
    const turned = fieldChange(two, parts('slayer', 'kreator'), parts('kreator', 'slayer'));
    expect(turned && applyFieldChange(two, turned).tags).toEqual(parts('kreator', 'slayer').tags);
    const role = (name: string) => ({ tags: [['p', key, '', name]], lines: [] });
    const host: DisplayableEvent = { ...event, tags: [['p', key, '', 'host']] };
    expect(fieldChange(host, role('host'), role('speaker'))).toMatchObject({
      add: role('speaker'),
    });
  });
});
