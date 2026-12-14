import { describe, expect, it } from 'vitest';
import { encodeNpub } from '../nostr/nip19';
import {
  applyCompletion,
  completionAt,
  mentionName,
  showMentions,
  unshowMentions,
} from './textCompletion';

describe('completionAt', () => {
  it('finds the word typed after the trigger', () => {
    expect(completionAt('hi @ali', 7, '@')).toEqual({ start: 3, end: 7, query: 'ali' });
    expect(completionAt('@', 1, '@')).toEqual({ start: 0, end: 1, query: '' });
    expect(completionAt('(@bob', 5, '@')).toEqual({ start: 1, end: 5, query: 'bob' });
  });

  it('takes names of up to three words', () => {
    expect(completionAt('hi @juraj kar', 13, '@')).toEqual({
      start: 3,
      end: 13,
      query: 'juraj kar',
    });
    expect(completionAt('@a b c', 6, '@')?.query).toBe('a b c');
    expect(completionAt('@a b c d', 8, '@')).toBeUndefined();
  });

  it('ignores e-mail addresses, finished names and text past the caret', () => {
    expect(completionAt('me@example', 10, '@')).toBeUndefined();
    expect(completionAt('@alice\nand', 10, '@')).toBeUndefined();
    expect(completionAt('@alice  and', 11, '@')).toBeUndefined();
    expect(completionAt('@ alice', 7, '@')).toBeUndefined();
    expect(completionAt('@alice', 0, '@')).toBeUndefined();
  });
});

describe('applyCompletion', () => {
  it('replaces the match and puts the caret after a space', () => {
    const match = { start: 3, end: 7, query: 'ali' };
    expect(applyCompletion('hi @ali', match, 'nostr:npub1x')).toEqual({
      text: 'hi nostr:npub1x ',
      caret: 16,
    });
    expect(applyCompletion('hi @ali there', match, 'X')).toEqual({ text: 'hi X there', caret: 5 });
  });
});

describe('shown mentions', () => {
  const juraj = { shown: '@Juraj', insert: 'nostr:npub1j' };
  const karpis = { shown: '@Juraj Karpis', insert: 'nostr:npub1k' };

  it('shows each mention by its name and turns it back', () => {
    const text = 'hi nostr:npub1k and nostr:npub1j!';
    const shown = showMentions(text, [juraj, karpis]);
    expect(shown).toBe('hi @Juraj Karpis and @Juraj!');
    expect(unshowMentions(shown, [juraj, karpis])).toBe(text);
  });

  it('turns back whole names only, and leaves an edited name as text', () => {
    expect(unshowMentions('@Jurajx @Jura', [juraj])).toBe('@Jurajx @Jura');
  });

  it('names a second person of the same name apart', () => {
    expect(mentionName('@Juraj', 'nostr:npub1j', [juraj], 'npub1j…')).toBe('@Juraj');
    expect(mentionName('@Juraj', 'nostr:npub1x', [juraj], 'npub1x…')).toBe('@Juraj (npub1x…)');
  });
});

describe('encodeNpub', () => {
  it('encodes a hex pubkey', () => {
    expect(encodeNpub('3bf0c63fcb93463407af97a5e5ee64fa883d107ef9e558472c4eb9aaaefa459d')).toBe(
      'npub180cvv07tjdrrgpa0j7j7tmnyl2yr6yr7l8j4s3evf6u64th6gkwsyjh6w6'
    );
    expect(encodeNpub('xyz')).toBeUndefined();
  });
});
