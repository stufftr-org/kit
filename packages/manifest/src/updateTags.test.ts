import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import { applyUpdateCommentsToEvent, isUpdateEvent, suggestedUpdates } from './eventUpdates';
import type { NostrPostManifest } from './types';
import {
  applyUpdateTags,
  changesOf,
  type FieldParts,
  fieldChange,
  updateTagsOf,
} from './updateTags';

const key = 'a'.repeat(64);
const page = (d: string) => `30818:${key}:${d}`;
const line = (d: string, relays?: string[]) =>
  `Bands: nostr:${encodeNaddr(page(d), ...((relays ? [relays] : []) as []))}`;
const manifest = {
  id: 'gig',
  version: '1',
  fields: [
    {
      id: 'bands',
      type: 'ref[]',
      uiPlugin: 'entity',
      metadata: { label: 'Bands' },
      mapTo: [
        { kind: 31923, target: 'tag', tagName: 'a' },
        { kind: 31923, target: 'content' },
      ],
    },
  ],
} as unknown as NostrPostManifest;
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
const change = fieldChange(event, 'bands', parts('slayer'), parts('slayer', 'kreator'));
const comment = (tags: DisplayableEvent['tags'], pubkey = 'fan'): DisplayableEvent => ({
  id: 'c1',
  kind: 1111,
  pubkey,
  created_at: 2,
  content: 'Bands: Slayer, Kreator',
  tags,
});

describe('changed tags in an update comment (ADR-0030)', () => {
  it('says only what changed, wrapped, and reads it back', () => {
    const tags = updateTagsOf(change ? [change] : []);
    expect(tags).toEqual([
      ['update', 'bands', 'add', 'a', page('kreator')],
      ['update', 'bands', 'add', 'content', line('kreator')],
    ]);
    expect(changesOf(tags)).toEqual([change]);
    expect(fieldChange(event, 'bands', parts('slayer'), parts('slayer'))).toBeUndefined();
  });

  it("changes the field's tags and lines and keeps the rest", () => {
    const other = fieldChange(event, 'bands', parts('slayer'), parts('kreator'));
    expect(applyUpdateTags(event, manifest, updateTagsOf(other ? [other] : []))).toEqual({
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
    const turned = fieldChange(
      two,
      'bands',
      parts('slayer', 'kreator'),
      parts('kreator', 'slayer')
    );
    const { tags } = applyUpdateTags(two, manifest, updateTagsOf(turned ? [turned] : []));
    expect(tags).toEqual(parts('kreator', 'slayer').tags);
    const role = (name: string) => ({ tags: [['p', key, '', name]], lines: [] });
    const host: DisplayableEvent = { ...event, tags: [['p', key, '', 'host']] };
    expect(fieldChange(host, 'who', role('host'), role('speaker'))).toMatchObject({
      add: role('speaker'),
    });
  });

  it('does nothing once the post has changed, for unknown fields or its address', () => {
    const other = fieldChange(event, 'bands', parts('slayer'), parts('kreator'));
    const tags = updateTagsOf(other ? [other] : []);
    const later: DisplayableEvent = { ...event, tags: [['d', 'x']] };
    expect(applyUpdateTags(later, manifest, tags)).toBe(later);
    const unknown = [['update', 'nope', 'add', 'title', 'X']];
    expect(applyUpdateTags(event, manifest, unknown)).toBe(event);
    expect(applyUpdateTags(event, manifest, [['update', 'bands', 'add', 'd', 'y']])).toBe(event);
  });

  it("is a suggestion, applied for the viewer who accepts it or when an editor's", () => {
    const tags = updateTagsOf(change ? [change] : []);
    const fan = comment(tags);
    expect(isUpdateEvent(fan)).toBe(true);
    expect(isUpdateEvent(comment([['a', page('slayer')]]))).toBe(false);
    expect(suggestedUpdates(event, [fan])).toEqual([fan]);
    expect(applyUpdateCommentsToEvent(event, manifest, [fan])).toEqual(event);
    const shown = applyUpdateCommentsToEvent(event, manifest, [fan], [], new Set(['c1']));
    expect(shown.tags).toContainEqual(['a', page('kreator')]);
    const own = applyUpdateCommentsToEvent(event, manifest, [comment(tags, 'author')]);
    expect(own.content).toBe(`Two bands.\n${line('slayer')}\n${line('kreator')}`);
  });
});
