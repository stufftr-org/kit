import { checkResult } from '@stufftr/plugins/checks';
import type { PostField } from '@stufftr/plugins/types';
import { describe, expect, it } from 'vitest';
import {
  fieldRoles,
  mentionCompletion,
  mentionsFromText,
  mentionsIn,
  peopleFromTags,
  personFromText,
  personTag,
  profilePlugin,
  withoutPerson,
  withPerson,
} from './core';

const HEX = '3bf0c63fcb93463407af97a5e5ee64fa883d107ef9e558472c4eb9aaaefa459d';
const NPUB = 'npub180cvv07tjdrrgpa0j7j7tmnyl2yr6yr7l8j4s3evf6u64th6gkwsyjh6w6';
const other = 'b'.repeat(64);

const field: PostField = {
  id: 'participants',
  type: 'profile[]',
  uiPlugin: 'profile',
  input: { value: { schema: { maxItems: 2 } }, roles: ['host', 'speaker'] },
  mapTo: [{ kind: 31923, target: 'tag', tagName: 'p' }],
};

describe('personFromText', () => {
  it('reads npubs, hex keys and nostr: links; not names', () => {
    expect(personFromText(NPUB)).toEqual({ pubkey: HEX });
    expect(personFromText(`nostr:${NPUB}`)).toEqual({ pubkey: HEX });
    expect(personFromText(HEX.toUpperCase())).toEqual({ pubkey: HEX });
    expect(personFromText('fiatjaf')).toBeUndefined();
  });
});

describe('p tags', () => {
  it('writes relay and role only as far as needed', () => {
    expect(personTag({ pubkey: HEX })).toEqual(['p', HEX]);
    expect(personTag({ pubkey: HEX, relay: 'wss://r' })).toEqual(['p', HEX, 'wss://r']);
    expect(personTag({ pubkey: HEX, role: 'speaker' })).toEqual(['p', HEX, '', 'speaker']);
  });

  it('reads people back, each once', () => {
    expect(
      peopleFromTags([
        ['p', HEX, '', 'host'],
        ['p', other, 'wss://r'],
        ['p', HEX, '', 'speaker'],
        ['p', 'not-a-key'],
        ['e', other],
      ])
    ).toEqual([
      { pubkey: HEX, role: 'host' },
      { pubkey: other, relay: 'wss://r' },
    ]);
  });

  it('round-trips through the plugin', () => {
    const people = [{ pubkey: HEX, role: 'host' }, { pubkey: other }];
    const tags = profilePlugin.extraTags?.(people, field) ?? [];
    expect(profilePlugin.serializeValue?.(people[0], field)).toBe('');
    expect(profilePlugin.resolveFromTags?.(tags, field)).toEqual(people);
  });
});

describe('editing and checking people', () => {
  it('adds, updates the role of and removes people', () => {
    const people = withPerson([{ pubkey: HEX }], { pubkey: other });
    expect(withPerson(people, { pubkey: HEX, role: 'host' })).toEqual([
      { pubkey: HEX, role: 'host' },
      { pubkey: other },
    ]);
    expect(withoutPerson(people, HEX)).toEqual([{ pubkey: other }]);
  });

  it('validates keys and the maximum', () => {
    expect(checkResult(profilePlugin, [{ pubkey: HEX }], field).success).toBe(true);
    expect(checkResult(profilePlugin, [{ pubkey: 'x' }], field).success).toBe(false);
    const three = [{ pubkey: HEX }, { pubkey: other }, { pubkey: 'c'.repeat(64) }];
    expect(checkResult(profilePlugin, three, field)).toMatchObject({
      success: false,
    });
    expect(fieldRoles(field)).toEqual(['host', 'speaker']);
  });
});

describe('mentions', () => {
  const mentions: PostField = {
    id: 'mentions',
    type: 'profile[]',
    uiPlugin: 'profile',
    attachTo: 'content',
    mapTo: [{ kind: 1, target: 'tag', tagName: 'p' }],
  };

  it('finds nostr: mentions in a text, each once', () => {
    expect(mentionsIn(`hi nostr:${NPUB} and nostr:${NPUB}, ${NPUB} alone`)).toEqual([
      { pubkey: HEX },
    ]);
    expect(mentionsIn('no mentions')).toEqual([]);
  });

  it('completes a profile as its nostr:npub', () => {
    expect(mentionCompletion(HEX, { name: 'fiatjaf', nip05: 'f@x', picture: 'https://p' })).toEqual(
      {
        label: 'fiatjaf',
        detail: expect.stringMatching(/^f@x · npub1/),
        image: 'https://p',
        insert: `nostr:${NPUB}`,
        showAs: '@fiatjaf',
      }
    );
  });

  it('adds the people mentioned in the text it is attached to', () => {
    const enriched = mentionsFromText(
      { content: `thanks nostr:${NPUB}`, mentions: [{ pubkey: other }] },
      mentions,
      'content'
    );
    expect(enriched).toEqual({ mentions: [{ pubkey: other }, { pubkey: HEX }] });
    expect(mentionsFromText({ content: 'nothing' }, mentions, 'content')).toEqual({});
  });
});
