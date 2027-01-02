/**
 * @stufftr/calendar - Events suggested for somebody's calendar (ADR-0035): a comment on it with a line
 * `add:events:nostr:naddr1…` for each, or the calendar's `a` tag on the event itself, its author's
 * request (NIP-52). Adding is the owner's yes. No DOM dependencies.
 */

import { linkAddressOf } from '@stufftr/core/nostr/address';
import { commentTags } from '@stufftr/core/nostr/comments';
import type { NostrTag, UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { type BookmarkList, hasItem, itemFor, itemFromText } from '@stufftr/list';
import type { SignedEvent } from '@stufftr/signer';
import { isCalendarEventAddress } from './rsvp';

const ADD_LINE = /^\s*add\s*:\s*events\s*:\s*(\S+)\s*$/i;
const DECLINED = new Set(['-', '👎']);
const REACTION_KIND = 7;

/** An event suggested for a calendar, once however many suggest it */
export interface Suggestion {
  /** The event's address (`31923:<pubkey>:<d-tag>`) */
  address: string;
  /** The comments that suggest it, or the event itself (its author's request), oldest first */
  from: SuggestedBy[];
  /** The calendar's owner said no, with a 👎 or an answer; `text` is the answer's */
  declined?: { text?: string };
}

export interface SuggestedBy {
  event: SignedEvent;
  /** What a comment says beside its `add:` lines */
  note: string;
}

/** The calendar events a comment's `add:events:` lines name, and the rest of its text */
export function suggestedIn(content: string): { addresses: string[]; note: string } {
  const lines = content.split('\n');
  const addressIn = (line: string): string | undefined => {
    const item = itemFromText(ADD_LINE.exec(line)?.[1] ?? '', 'events');
    return item && isCalendarEventAddress(item.value) ? item.value : undefined;
  };
  return {
    addresses: [...new Set(lines.flatMap((line) => addressIn(line) ?? []))],
    note: lines
      .filter((line) => !ADD_LINE.test(line))
      .join('\n')
      .trim(),
  };
}

/** The comment that suggests the event at `address` for `calendar`, before signing */
export function suggestionComment(
  calendar: BookmarkList,
  address: string,
  pubkey: string,
  { note = '', relays = [] }: { note?: string; relays?: string[] } = {}
): UnsignedNostrEvent {
  const { kind, tags } = commentTags({
    rootEventId: calendar.event.id ?? '',
    rootKind: calendar.kind,
    rootPubkey: calendar.pubkey,
    rootAddress: calendar.address,
  });
  const author = address.split(':')[1] ?? '';
  const quote: NostrTag = ['q', address, relays[0] ?? '', author];
  const line = `add:events:nostr:${encodeNaddr(address, relays) ?? ''}`;
  return {
    kind,
    pubkey,
    created_at: Math.floor(Date.now() / 1000),
    content: [line, note.trim()].filter(Boolean).join('\n'),
    tags: [...tags, quote],
  };
}

/** The owner's answer to a comment that suggests something, before signing */
export function suggestionAnswer(
  calendar: BookmarkList,
  comment: SignedEvent,
  text: string
): UnsignedNostrEvent {
  const { kind, tags } = commentTags({
    rootEventId: calendar.event.id ?? '',
    rootKind: calendar.kind,
    rootPubkey: calendar.pubkey,
    rootAddress: calendar.address,
    parentEventId: comment.id,
    parentPubkey: comment.pubkey,
  });
  const created_at = Math.floor(Date.now() / 1000);
  return { kind, pubkey: calendar.pubkey, created_at, content: text.trim(), tags };
}

const suggests = (event: SignedEvent, address: string): string[] => {
  if (event.kind !== REACTION_KIND && event.tags.some(([n, v]) => n === 'A' && v === address)) {
    return suggestedIn(event.content).addresses;
  }
  const own = linkAddressOf(event) ?? '';
  const asks = event.tags.some(([name, value]) => name === 'a' && value === address);
  return asks && isCalendarEventAddress(own) ? [own] : [];
};

/**
 * What is suggested for `calendar` and isn't in it, from `events`: the comments on it, the events that
 * name it, and `answers` of its owner to those (reactions, comments)
 */
export function suggestionsFor(
  calendar: BookmarkList,
  events: readonly SignedEvent[],
  answers: readonly SignedEvent[] = []
): Suggestion[] {
  const found = new Map<string, SuggestedBy[]>();
  for (const event of [...events].sort((a, b) => a.created_at - b.created_at)) {
    const note = isCalendarEventAddress(linkAddressOf(event) ?? '')
      ? ''
      : suggestedIn(event.content).note;
    for (const address of suggests(event, calendar.address)) {
      if (hasItem(calendar, itemFor(address))) continue;
      found.set(address, [...(found.get(address) ?? []), { event, note }]);
    }
  }
  const owners = answers.filter(({ pubkey }) => pubkey === calendar.pubkey);
  return [...found].map(([address, from]) => {
    const ids = new Set(from.map(({ event }) => event.id));
    const said = owners.filter(({ tags }) =>
      tags.some(
        ([name, value = '']) =>
          (name === 'e' && ids.has(value)) || (name === 'a' && value === address)
      )
    );
    const text = said.find(({ kind }) => kind !== REACTION_KIND)?.content;
    const isDeclined =
      text !== undefined || said.some((s) => s.kind === REACTION_KIND && DECLINED.has(s.content));
    return { address, from, ...(isDeclined ? { declined: text ? { text } : {} } : {}) };
  });
}
