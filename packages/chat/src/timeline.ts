/**
 * What a conversation shows: its events folded into one entry per message, with the message's
 * reactions, latest edit and deletion. The rules match other Marmot clients (White Noise, as in
 * Nostrautica's `timeline.ts`, MIT): only a message's author edits or deletes it.
 */

import { compareText } from '@stufftr/core/helpers/compare';
import { webUrl } from '@stufftr/core/helpers/url';
import { type CustomEmoji, customEmojiIn } from '@stufftr/core/nostr/customEmoji';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { EDIT_KIND, HIDE_KIND, isShownMessage, MUTE_KIND, REACTION_KIND } from './messages';
import { now } from './rumor';
import { repliesByThread, threadOf } from './threadTags';
import type { ChatMessage, HiddenReason } from './types';

export interface ReactionCount {
  emoji: string;
  /** The image of a custom emoji (NIP-30) */
  image?: string;
  pubkeys: readonly string[];
  /** The reactions themselves, oldest first */
  messages: readonly ChatMessage[];
}

export interface TimelineEntry {
  message: ChatMessage;
  /** The text to show: the latest edit's, else the message's */
  text: string;
  /** The custom emoji in the text (NIP-30) */
  emoji?: readonly CustomEmoji[];
  edited: boolean;
  /** Nothing of it is shown: its author deleted it, or it's `hidden` */
  deleted: boolean;
  /** Someone else took it away; the user may still see it (`revealed`) */
  hidden?: HiddenReason;
  reactions: readonly ReactionCount[];
  /** How many replies its thread has */
  replies: number;
}

export interface TimelineOptions {
  /** Only this thread: its first message and the replies */
  thread?: string;
  /** With the replies in threads, e.g. for a search; else they show in their thread only */
  all?: boolean;
  /** Hidden messages the user wants to see, by id */
  revealed?: ReadonlySet<string>;
}

const target = (message: ChatMessage): string | undefined =>
  message.tags.filter((t) => t[0] === 'e').at(-1)?.[1];

/** The milliseconds of a message's time, which orders those of the same second */
export const MS_TAG = 'ms';

const ms = ({ tags }: ChatMessage): number => Number(tags.find((t) => t[0] === MS_TAG)?.[1]) || 0;

export const byTime = (a: ChatMessage, b: ChatMessage): number =>
  a.created_at - b.created_at || ms(a) - ms(b) || compareText(a.id, b.id);

const groupByTarget = (messages: readonly ChatMessage[]): Map<string, ChatMessage[]> => {
  const groups = new Map<string, ChatMessage[]>();
  for (const message of messages) {
    const id = target(message);
    if (id) groups.set(id, [...(groups.get(id) ?? []), message]);
  }
  return groups;
};

const countReactions = (
  reactions: readonly ChatMessage[],
  gone: (reaction: ChatMessage) => boolean
): ReactionCount[] => {
  const counts = new Map<string, { image?: string; messages: ChatMessage[] }>();
  for (const reaction of reactions) {
    if (gone(reaction)) continue;
    const emoji = reaction.content === '+' || !reaction.content ? '❤️' : reaction.content;
    const image = webUrl(reaction.tags.find((t) => t[0] === 'emoji')?.[2]);
    const count = counts.get(emoji) ?? { ...(image ? { image } : {}), messages: [] };
    count.messages.push(reaction);
    counts.set(emoji, count);
  }
  return [...counts].map(([emoji, count]) => ({
    emoji,
    ...count,
    pubkeys: [...new Set(count.messages.map((m) => m.pubkey))],
  }));
};

/** Without what the reader hid in public channels (NIP-28) */
function withoutHidden(messages: readonly ChatMessage[], reader: string): readonly ChatMessage[] {
  const hidden = new Set(
    messages
      .filter((m) => m.pubkey === reader && (m.kind === HIDE_KIND || m.kind === MUTE_KIND))
      .flatMap((m) => m.tags.filter((t) => t[0] === (m.kind === HIDE_KIND ? 'e' : 'p')))
      .map((t) => t[1])
  );
  return hidden.size === 0
    ? messages
    : messages.filter((m) => m.pubkey === reader || !(hidden.has(m.id) || hidden.has(m.pubkey)));
}

/** What a message says now, with the custom emoji of the edit, or of the message */
const shownText = (
  message: ChatMessage,
  edit: ChatMessage | undefined
): Pick<TimelineEntry, 'text' | 'emoji'> => {
  const emoji = customEmojiIn([...(edit?.tags ?? []), ...message.tags]);
  return { text: (edit ?? message).content, ...(emoji.length > 0 ? { emoji } : {}) };
};

/** The conversation's entries, oldest first, as `reader` sees them */
export function timeline(
  messages: readonly ChatMessage[],
  reader = '',
  { thread, all = false, revealed }: TimelineOptions = {}
): TimelineEntry[] {
  const sorted = [...withoutHidden(messages, reader)].sort(byTime);
  const ofKind = (kind: number) => groupByTarget(sorted.filter((m) => m.kind === kind));
  const reactions = ofKind(REACTION_KIND);
  const edits = ofKind(EDIT_KIND);
  const deletions = ofKind(DELETION_KIND);
  const isDeleted = (m: ChatMessage) =>
    (deletions.get(m.id) ?? []).some((d) => d.pubkey === m.pubkey);
  const threads = repliesByThread(sorted);
  const isHere = (m: ChatMessage) =>
    thread ? m.id === thread || threadOf(m) === thread : all || !threadOf(m);
  return sorted
    .filter((m) => isShownMessage(m.kind) && isHere(m))
    .map((message) => {
      const edit = (edits.get(message.id) ?? []).filter((e) => e.pubkey === message.pubkey).at(-1);
      const gone = isDeleted(message);
      const hidden = !gone && !revealed?.has(message.id) ? message.hidden : undefined;
      const deleted = gone || !!hidden;
      return {
        message,
        ...(deleted ? { text: '' } : shownText(message, edit)),
        edited: !!edit && !deleted,
        deleted,
        ...(hidden ? { hidden } : {}),
        reactions: deleted ? [] : countReactions(reactions.get(message.id) ?? [], isDeleted),
        replies: (threads.get(message.id) ?? []).filter((m) => !isDeleted(m) && !m.hidden).length,
      };
    });
}

/** Entries by day (local time), for the separators between them */
export function byDay(
  entries: readonly TimelineEntry[]
): Array<{ day: string; entries: TimelineEntry[] }> {
  const days: Array<{ day: string; entries: TimelineEntry[] }> = [];
  for (const entry of entries) {
    const date = new Date(entry.message.created_at * 1000);
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

/** Entries whose text has `query`, the newest first */
export function searchTimeline(entries: readonly TimelineEntry[], query: string): TimelineEntry[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return [];
  return entries.filter((e) => e.text.toLowerCase().includes(wanted)).reverse();
}

/** Reading a chat, or a thread of it, now reads up to its last message; a clock ahead doesn't count */
export function readUpTo(messages: readonly ChatMessage[], thread?: string, from = 0): number {
  const read = messages.filter((m) => threadOf(m) === thread);
  return Math.min(Math.max(from, ...read.map((m) => m.created_at)), now());
}

/**
 * How many of them `reader` hasn't read: others' messages after `readAt`, and after their own
 * newest one, as who answers has read what came before, on whichever device (#629)
 */
export function unreadCount(entries: readonly TimelineEntry[], reader: string, readAt = 0): number {
  const answered = entries.filter((e) => e.message.pubkey === reader).at(-1);
  const upTo = Math.max(readAt, answered?.message.created_at ?? 0);
  return entries.filter((e) => e.message.pubkey !== reader && e.message.created_at > upTo).length;
}
