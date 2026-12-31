import { describe, expect, it } from 'vitest';
import { deletion, reaction, textMessage } from './messages';
import { answersTo, choose, otherReactions, questionMessage, questionOf } from './questions';
import { timeline } from './timeline';
import type { ChatMessage, MessageDraft } from './types';

const [ME, ANN, BEN] = ['1', '2', '3'].map((c) => c.repeat(64)) as [string, string, string];

const QUESTION = {
  text: 'Are you coming?',
  choices: [
    { emoji: '👍', label: 'Yes' },
    { emoji: '👎', label: 'No' },
  ],
};

let count = 0;
const sent = (pubkey: string, draft: MessageDraft): ChatMessage => {
  count += 1;
  return {
    kind: 14,
    tags: [],
    ...draft,
    id: String(count).padStart(64, '0'),
    pubkey,
    created_at: count,
    conversation: 'c',
    state: 'sent',
  };
};

const asked = sent(ANN, questionMessage(QUESTION));
const answersIn = (...rest: ChatMessage[]) => {
  const [entry] = timeline([asked, ...rest], ME);
  if (!entry) throw new Error('no entry');
  const answers = answersTo(QUESTION, entry.reactions).map((a) => a.pubkeys);
  return { entry, answers };
};
const reacts = (pubkey: string, emoji: string) => sent(pubkey, reaction(asked, emoji));

describe('a question answered by emoji', () => {
  it('is a plain message for other apps, and marked for ours', () => {
    expect(asked.content).toBe('Are you coming?\n👍 Yes\n👎 No');
    expect(questionOf(asked)).toEqual(QUESTION);
    // The same lines written by accident
    expect(questionOf({ tags: textMessage(asked.content).tags ?? [] })).toBeUndefined();
  });

  it.each([
    ['no list', { text: 'Hm?', choices: 'x' }],
    ['one choice', { text: 'Hm?', choices: [QUESTION.choices[0]] }],
    [
      'the same emoji twice',
      { text: 'Hm?', choices: ['👍', '👍🏽'].map((emoji) => ({ emoji, label: 'a' })) },
    ],
    ['a choice without a text', { text: 'Hm?', choices: [{ emoji: '👍' }, QUESTION.choices[1]] }],
  ])('is not one with %s', (_what, data) => {
    const tags = [
      ['stufftr-type', 'stufftr/question'],
      ['stufftr-data', JSON.stringify(data)],
    ];
    expect(questionOf({ tags })).toBeUndefined();
  });

  it('counts each person once, by their last answer, in any skin tone', () => {
    const { answers, entry } = answersIn(
      reacts(BEN, '👎'),
      reacts(BEN, '👍🏽'),
      reacts(ME, '👍'),
      reacts(ME, '🎉')
    );
    expect(answers).toEqual([[BEN, ME], []]);
    expect(otherReactions(QUESTION, entry.reactions).map((r) => r.emoji)).toEqual(['🎉']);
  });

  it('takes the earlier answer back with another one, or with the same again', () => {
    const first = reacts(ME, '👍');
    const { entry } = answersIn(first, reacts(BEN, '👍'));
    const other = choose(QUESTION, entry, ME, '👎');
    expect(other).toEqual([deletion(first), reaction(asked, '👎')]);
    expect(choose(QUESTION, entry, ME, '👍')).toEqual([deletion(first)]);
    expect(answersIn(first, ...other.map((d) => sent(ME, d))).answers).toEqual([[], [ME]]);
  });
});
