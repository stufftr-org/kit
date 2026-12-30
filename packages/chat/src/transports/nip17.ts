/**
 * NIP-17: private chats between a few people. Every message is sealed and wrapped for each member
 * (NIP-59) and sent to their inbox relays (kind 10050); a chat is its set of members.
 */

import { isPubkey } from '@stufftr/core/helpers/hex';
import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { EXPIRATION_TAG } from '../disappearing';
import { encryptedFiles } from '../files';
import { giftWrap } from '../giftWrap';
import { APP_DATA_KIND, EDIT_KIND, FILE_KIND, REACTION_KIND } from '../messages';
import { sendTo } from '../relays';
import type {
  ChatSigner,
  ChatTransport,
  Conversation,
  Rumor,
  TransportContext,
  TransportSession,
} from '../types';

const NIP17_TEXT_KIND = 14;
// App data: a group space's keys and requests for them (#720), wrapped for the members like the rest
const KINDS = [NIP17_TEXT_KIND, FILE_KIND, REACTION_KIND, DELETION_KIND, EDIT_KIND, APP_DATA_KIND];

const membersTarget = (members: readonly string[]): string =>
  [...new Set(members)].sort().join('+');

const conversationOf = (members: readonly string[], title?: string): Conversation => {
  const target = membersTarget(members);
  return {
    id: `nip17:${target}`,
    transport: 'nip17',
    target,
    members: target.split('+'),
    ...(title ? { title } : {}),
  };
};

/** The id of the chat of these people, the user included */
export const groupIdOf = (members: readonly string[]): string => conversationOf(members).id;

/** The people of a message: its author and its `p` tags */
const conversationOfRumor = (rumor: Rumor): Conversation =>
  conversationOf(
    [rumor.pubkey, ...rumor.tags.flatMap((t) => (t[0] === 'p' && isPubkey(t[1]) ? [t[1]] : []))],
    rumor.tags.find((t) => t[0] === 'subject')?.[1]
  );

/** A NIP-17 message's tags: its members, and its title when the chat has one */
const nip17Tags = (conversation: Conversation, pubkey: string): string[][] => [
  ...conversation.members.filter((m) => m !== pubkey).map((m) => ['p', m]),
  ...(conversation.title ? [['subject', conversation.title]] : []),
];

/** Sends the rumor to each person who has an inbox, one after another; whether anyone got it */
/** NIP-17: relays may delete a wrap once its message expires */
const expiration = (rumor: Rumor): string[][] =>
  rumor.tags.filter((t) => t[0] === EXPIRATION_TAG).slice(0, 1);

async function sendToEach(
  rumor: Rumor,
  people: ReadonlyArray<{ pubkey: string; relays: readonly string[] }>,
  signer: ChatSigner
): Promise<boolean> {
  const sent: boolean[] = [];
  for (const { pubkey, relays } of people) {
    if (relays.length > 0)
      sent.push(await sendTo(await giftWrap(rumor, pubkey, signer, expiration(rumor)), relays));
  }
  return sent.includes(true) || people.length === 0;
}

export function nip17Transport(): ChatTransport {
  const connect = async (context: TransportContext): Promise<TransportSession> => {
    const { pubkey, signer, inbox } = context;
    const stop = inbox.read(KINDS, (rumor) => {
      const conversation = conversationOfRumor(rumor);
      // Wrapped for the user, but not one of their chats
      if (!conversation.members.includes(pubkey)) return;
      context.onConversation(conversation);
      context.onMessage({ ...rumor, conversation: conversation.id, state: 'sent' });
    });
    const conversationWith = (others: readonly string[], title?: string): Result<Conversation> =>
      others.every((m) => isPubkey(m))
        ? ok(conversationOf([pubkey, ...others], title))
        : fail('Not a pubkey');
    const send = async (conversation: Conversation, rumor: Rumor): Promise<Result<undefined>> => {
      await inbox.announce();
      const others = conversation.members.filter((m) => m !== pubkey);
      const people = await Promise.all(
        others.map(async (member) => ({ pubkey: member, relays: await inbox.relaysOf(member) }))
      );
      // NIP-17: without inbox relays a person isn't ready for private messages
      if (people.length > 0 && people.every((p) => p.relays.length === 0)) {
        return fail('They have no inbox for private messages yet');
      }
      const sent = await sendToEach(rumor, people, signer);
      const copy = await giftWrap(rumor, pubkey, signer, expiration(rumor));
      await context.markKnown(copy.id);
      await sendTo(copy, await inbox.relaysOf(pubkey));
      return sent ? ok(undefined) : fail('No relay took the message');
    };
    return {
      open: async (target) => conversationWith(target.split('+').filter(Boolean)),
      create: async ({ members = [], title }) => conversationWith(members, title),
      send: (conversation, rumor) =>
        send(conversation, rumor).catch((error: unknown) =>
          fail(error instanceof Error ? error : String(error))
        ),
      reaches: async (pubkeys) => {
        const relays = await Promise.all(pubkeys.map(inbox.relaysOf));
        return pubkeys.filter((_, i) => (relays[i]?.length ?? 0) > 0);
      },
      files: encryptedFiles,
      stop,
    };
  };
  return {
    id: 'nip17',
    level: 'basic',
    capabilities: {
      create: ['dm', 'group'],
      invite: false,
      remove: 'newChat',
      files: true,
      reactions: true,
      disappearing: 'message',
    },
    fromAnyone: true,
    textKind: NIP17_TEXT_KIND,
    tagsFor: nip17Tags,
    connect,
  };
}
