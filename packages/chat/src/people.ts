/** Names and pictures of people and chats */

import { decodeProfile, encodeNpub } from '@stufftr/core/nostr/nip19';
import { markdownText } from '@stufftr/plugin-markdown';
import { getCachedProfile } from '@stufftr/signer';
import { isWithPeople } from './security';
import type { Conversation } from './types';

/** The profile's own name (ignoring personal nicknames) */
export const profileNameOf = (pubkey: string): string => {
  const profile = getCachedProfile(pubkey);
  return (
    profile?.display_name || profile?.name || `${(encodeNpub(pubkey) ?? pubkey).slice(0, 12)}…`
  );
};

export const nameOf = (pubkey: string, nicknames?: Readonly<Record<string, string>>): string =>
  nicknames?.[pubkey]?.trim() || profileNameOf(pubkey);

/** A text with its mentions (`nostr:npub1…`, NIP-27) as names: `@Alice` */
export const withNames = (text: string, nicknames?: Readonly<Record<string, string>>): string =>
  text.replace(/nostr:((?:npub1|nprofile1)[a-z0-9]+)/g, (mention, code: string) => {
    const pubkey = decodeProfile(code)?.pubkey;
    return pubkey ? `@${nameOf(pubkey, nicknames)}` : mention;
  });

/** A message as plain text, for a preview or a notification: no Markdown signs, mentions as names */
export const plainText = (text: string): string => withNames(markdownText(text));

/** A message on one line, for a chat's row in the list */
export const previewText = (text: string): string =>
  plainText(text)
    .replace(/\s*\n+\s*/g, ' ')
    .trim();

/** Only https pictures: others aren't loaded */
export const pictureOf = (pubkey: string): string | undefined => {
  const picture = getCachedProfile(pubkey)?.picture;
  return picture?.startsWith('https://') ? picture : undefined;
};

/** Its community's: https, or one the transport decrypted (`data:`) */
export const communityPicture = ({
  community,
}: Pick<Conversation, 'community'>): string | undefined =>
  community?.picture && /^(https:\/\/|data:image\/)/.test(community.picture)
    ? community.picture
    : undefined;

const others = (conversation: Conversation, self: string): readonly string[] =>
  conversation.members.filter((m) => m !== self);

/** A chat's title, or the people in it; `you`: how the user's notes to self are called */
export const conversationName = (
  conversation: Conversation,
  self: string,
  you: string,
  options?: { title?: string; nicknames?: Readonly<Record<string, string>> }
): string => {
  if (options?.title?.trim()) return options.title.trim();
  if (conversation.title) return conversation.title;
  const people = others(conversation, self);
  if (people.length > 0) {
    return people
      .slice(0, 4)
      .map((p) => nameOf(p, options?.nicknames))
      .join(', ');
  }
  return conversation.members.length > 0 ? you : conversation.target.slice(0, 12);
};

export const conversationPicture = (
  conversation: Conversation,
  self: string
): string | undefined => {
  if (conversation.picture?.startsWith('https://')) return conversation.picture;
  const [only, ...more] = others(conversation, self);
  return only && more.length === 0 ? pictureOf(only) : undefined;
};

/**
 * The people of the user's chats, those of the newest chats first, each once (not the user). Not a
 * community's members: anyone joins it, so the user needn't know them, and there can be thousands
 */
export const chatPeople = (conversations: readonly Conversation[], self: string): string[] => [
  ...new Set(conversations.filter(isWithPeople).flatMap((c) => others(c, self))),
];
