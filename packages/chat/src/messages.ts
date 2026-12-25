/**
 * Making and reading messages: text, replies, reactions, edits, deletions, and typed messages
 * (structured data other code reads, e.g. a flow engine).
 */

import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { tagValue } from '@stufftr/core/nostr/tags';
import type { ChatMessage, MessageDraft, Rumor } from './types';

export const REACTION_KIND = 7;
export const EDIT_KIND = 1009;
export const FILE_KIND = 15;
/** Data for apps, e.g. a group's keys: never shown */
export const APP_DATA_KIND = 78;

/** NIP-28: the user's own choice not to see a message, or anything of a person */
export const HIDE_KIND = 43;
export const MUTE_KIND = 44;

/** Whether an event is a message of its own, not about another one and not data for apps */
export const isShownMessage = (kind: number): boolean =>
  ![REACTION_KIND, EDIT_KIND, DELETION_KIND, APP_DATA_KIND, HIDE_KIND, MUTE_KIND].includes(kind);

const NPUB = /(?:nostr:)?@?(npub1[02-9ac-hj-np-z]{58})/g;

/** The npubs a text mentions, each once, in the order they first appear */
export const mentionedNpubs = (text: string): string[] => [
  ...new Set([...text.matchAll(NPUB)].map((match) => match[1] as string)),
];

export interface TextOptions {
  /** The message this one answers */
  replyTo?: Pick<Rumor, 'id' | 'pubkey'>;
  /** Hex pubkeys the text mentions */
  mentions?: readonly string[];
  tags?: string[][];
}

export const textMessage = (content: string, options: TextOptions = {}): MessageDraft => ({
  content,
  tags: [
    ...(options.replyTo ? [['q', options.replyTo.id, '', options.replyTo.pubkey]] : []),
    ...[...new Set(options.mentions ?? [])].map((pubkey) => ['p', pubkey]),
    ...(options.tags ?? []),
  ],
});

/** The id of the message this one answers (`q`, or an `e` tag as other clients send it) */
export const repliedTo = (message: Pick<Rumor, 'kind' | 'tags'>): string | undefined =>
  message.kind === REACTION_KIND || message.kind === EDIT_KIND || message.kind === DELETION_KIND
    ? undefined
    : (tagValue(message.tags, 'q') ??
      message.tags.find((t) => t[0] === 'e' && t[3] !== 'root')?.[1]);

/** A reaction (NIP-25): a character, or a custom emoji (NIP-30) with its image */
export const reaction = (
  to: Pick<Rumor, 'id' | 'pubkey' | 'kind'>,
  emoji: string,
  image?: string
): MessageDraft => ({
  kind: REACTION_KIND,
  content: emoji,
  tags: [
    ['e', to.id],
    ['p', to.pubkey],
    ['k', String(to.kind)],
    ...(image ? [['emoji', emoji.replace(/^:|:$/g, ''), image]] : []),
  ],
});

export const edit = (of: Pick<Rumor, 'id'>, content: string): MessageDraft => ({
  kind: EDIT_KIND,
  content,
  tags: [['e', of.id]],
});

export const deletion = (of: Pick<Rumor, 'id' | 'kind'>): MessageDraft => ({
  kind: DELETION_KIND,
  content: '',
  tags: [
    ['e', of.id],
    ['k', String(of.kind)],
  ],
});

/** Hides a public channel's message for the user */
export const hide = (message: Pick<Rumor, 'id'>): MessageDraft => ({
  kind: HIDE_KIND,
  content: '',
  tags: [['e', message.id]],
});

/** Hides everything a person writes in public channels for the user */
export const mute = (pubkey: string): MessageDraft => ({
  kind: MUTE_KIND,
  content: '',
  tags: [['p', pubkey]],
});

/** Structured data in a message. Apps name their types, e.g. `my-app/offer`. */
export interface TypedContent {
  type: string;
  data: unknown;
  /** The manifest (`30078:pubkey:d-tag`) whose view shows `data` */
  manifest?: string;
  /** Who sent it first and when, if someone shared it again for people who joined later */
  resharedFrom?: { id: string; pubkey: string; created_at: number };
}

const TYPE_TAG = 'stufftr-type';
const DATA_TAG = 'stufftr-data';
const RESHARED_TAG = 'stufftr-reshared';

/** The tag names before the rename (#648): still read, so messages from older clients show */
const LEGACY_TAGS: Record<string, string> = {
  [TYPE_TAG]: 'nostr-post-type',
  [DATA_TAG]: 'nostr-post-data',
  [RESHARED_TAG]: 'nostr-post-reshared',
};

/** The tag `name`, or its name from before the rename */
const typedTag = (tags: readonly string[][], name: string): string[] | undefined =>
  tags.find((t) => t[0] === name) ?? tags.find((t) => t[0] === LEGACY_TAGS[name]);

/** A typed message; clients that don't know the type show `text` */
export const typedMessage = (content: TypedContent, text: string): MessageDraft => ({
  content: text,
  tags: [
    [TYPE_TAG, content.type],
    [DATA_TAG, JSON.stringify(content.data ?? null)],
    ...(content.manifest ? [['a', content.manifest]] : []),
    ...(content.resharedFrom
      ? [
          [
            RESHARED_TAG,
            content.resharedFrom.id,
            content.resharedFrom.pubkey,
            String(content.resharedFrom.created_at),
          ],
        ]
      : []),
  ],
});

/** A message's structured data, if it's a typed message with readable data */
export function typedContent(message: Pick<Rumor, 'tags'>): TypedContent | undefined {
  const type = typedTag(message.tags, TYPE_TAG)?.[1];
  const json = typedTag(message.tags, DATA_TAG)?.[1];
  if (!type || json === undefined) return undefined;
  const from = typedTag(message.tags, RESHARED_TAG);
  const manifest = message.tags.find((t) => t[0] === 'a' && t[1]?.startsWith('30078:'))?.[1];
  try {
    return {
      type,
      data: JSON.parse(json) as unknown,
      ...(manifest ? { manifest } : {}),
      ...(from?.[1] && from[2]
        ? { resharedFrom: { id: from[1], pubkey: from[2], created_at: Number(from[3]) || 0 } }
        : {}),
    };
  } catch {
    return undefined;
  }
}

/**
 * The typed message again, for members who joined later and can't read the first one. Whoever
 * shares it vouches for who sent it first: the original isn't signed.
 */
export const reshare = (message: ChatMessage): MessageDraft | undefined => {
  const content = typedContent(message);
  if (!content) return undefined;
  const { id, pubkey, created_at } = message;
  return typedMessage(
    { ...content, resharedFrom: content.resharedFrom ?? { id, pubkey, created_at } },
    message.content
  );
};
