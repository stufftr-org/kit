/**
 * Questions answered by emoji (#1008): a message whose lines after the question are its choices
 * (`👍 Yes`). An answer is a standard reaction, so people with other apps can answer too. Our tag
 * marks it, as anybody may write such lines by accident.
 */

import { deletion, reaction, typedContent, typedMessage } from './messages';
import { byTime, type ReactionCount, type TimelineEntry } from './timeline';
import type { MessageDraft } from './types';

const QUESTION = 'stufftr/question';

export interface Choice {
  emoji: string;
  label: string;
}

export interface Question {
  text: string;
  choices: readonly Choice[];
}

const MOST_CHOICES = 20;

/** The same emoji in any skin tone, and with or without the sign that asks for its colored form */
const plain = (emoji: string): string => emoji.replace(/[\u{1F3FB}-\u{1F3FF}\u{FE0F}]/gu, '');

export const isSameEmoji = (a: string, b: string): boolean => plain(a) === plain(b);

/** Whether a question can be sent: a text, and two or more choices with an emoji each */
export const isAskable = ({ text, choices }: Question): boolean =>
  !!text.trim() &&
  choices.length >= 2 &&
  choices.length <= MOST_CHOICES &&
  choices.every(({ emoji, label }) => plain(emoji) && label.trim()) &&
  new Set(choices.map((c) => plain(c.emoji))).size === choices.length;

export const questionMessage = ({ text, choices }: Question): MessageDraft => {
  const clean = choices.map(({ emoji, label }) => ({ emoji, label: label.trim() }));
  return typedMessage(
    { type: QUESTION, data: { text: text.trim(), choices: clean } },
    [text.trim(), ...clean.map(({ emoji, label }) => `${emoji} ${label}`)].join('\n')
  );
};

/** The question a message asks, if it is one: anybody can write it, so read carefully */
export function questionOf(message: { tags: string[][] }): Question | undefined {
  const content = typedContent(message);
  if (content?.type !== QUESTION) return undefined;
  const { text, choices } = (content.data ?? {}) as Record<string, unknown>;
  if (typeof text !== 'string' || !Array.isArray(choices)) return undefined;
  const read = choices.flatMap((choice: unknown): Choice[] => {
    const { emoji, label } = (choice ?? {}) as Record<string, unknown>;
    return typeof emoji === 'string' && typeof label === 'string' ? [{ emoji, label }] : [];
  });
  const question = { text, choices: read };
  return read.length === choices.length && isAskable(question) ? question : undefined;
}

export interface Answer extends Choice {
  /** Who chose it. A person has one choice: the last one, if another app let them take several */
  pubkeys: readonly string[];
}

const isAnswer = ({ choices }: Question, emoji: string): boolean =>
  choices.some((c) => isSameEmoji(c.emoji, emoji));

/** Each choice with who chose it */
export function answersTo(question: Question, reactions: readonly ReactionCount[]): Answer[] {
  const answers = reactions
    .flatMap(({ emoji, messages }) => messages.map((message) => ({ emoji, message })))
    .filter(({ emoji }) => isAnswer(question, emoji))
    .sort((a, b) => byTime(a.message, b.message));
  const last = new Map(answers.map(({ emoji, message }) => [message.pubkey, emoji]));
  return question.choices.map((choice) => ({
    ...choice,
    pubkeys: [...last].flatMap(([pubkey, emoji]) =>
      isSameEmoji(emoji, choice.emoji) ? [pubkey] : []
    ),
  }));
}

/** The reactions that aren't choices: they show as on any message */
export const otherReactions = (
  question: Question,
  reactions: readonly ReactionCount[]
): ReactionCount[] => reactions.filter(({ emoji }) => !isAnswer(question, emoji));

/**
 * What `pubkey` sends to choose `emoji`: their earlier answers taken back, then the new one.
 * Choosing the same again only takes it back.
 */
export function choose(
  question: Question,
  { message, reactions }: Pick<TimelineEntry, 'message' | 'reactions'>,
  pubkey: string,
  emoji: string
): MessageDraft[] {
  const earlier = reactions
    .filter((r) => isAnswer(question, r.emoji))
    .flatMap((r) => r.messages.filter((m) => m.pubkey === pubkey));
  const chosen = answersTo(question, reactions).find((a) => a.pubkeys.includes(pubkey));
  const isSame = !!chosen && isSameEmoji(chosen.emoji, emoji);
  return [...earlier.map(deletion), ...(isSame ? [] : [reaction(message, emoji)])];
}
