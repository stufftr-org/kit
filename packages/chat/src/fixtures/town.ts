/** Test helper: a pretend community with two channels, whose transport has threads */

import { type ChatOptions, createChat } from '../chat';
import { textMessage } from '../messages';
import { makeRumor, now } from '../rumor';
import { threadReply } from '../threads';
import type {
  ChatTransport,
  Conversation,
  MessageDraft,
  NewConversation,
  RemovedFrom,
  Rumor,
  TransportCapabilities,
  TransportEvents,
  TransportSession,
} from '../types';

export const [me, ann, ben] = ['1', '2', '3'].map((c) => c.repeat(64)) as [string, string, string];

/** The relay its invite links name */
export const INVITES = 'wss://invites.example.com';

const channel = (name: string): Conversation => ({
  id: `town:${name}`,
  transport: 'town',
  target: name,
  title: name,
  members: [me, ann, ben],
  community: { id: 'town', title: 'Town' },
});

interface TownOptions extends Pick<ChatOptions, 'store' | 'settings' | 'muteList'> {
  capabilities?: Partial<TransportCapabilities>;
  /** What else its transport can do */
  session?: Partial<TransportSession>;
}

export async function town({ capabilities, session, ...options }: TownOptions = {}) {
  const village: Conversation = {
    ...channel('square'),
    community: { id: 'village', title: 'Village' },
  };
  let events: TransportEvents | undefined;
  const channels = { general: channel('general'), music: channel('music') };
  const sent: Rumor[] = [];
  /** Communities the user founded */
  const founded: NewConversation[] = [];
  /** The links joined with */
  const joined: string[] = [];
  /** The relays each invite was read from; undefined: the link's */
  const previewed: Array<readonly string[] | undefined> = [];
  let removals: RemovedFrom[] = [];
  const transport: ChatTransport = {
    id: 'town',
    level: 'basic',
    capabilities: {
      create: ['community'],
      invite: false,
      files: false,
      reactions: true,
      threads: true,
      ...capabilities,
    },
    textKind: 9,
    tagsFor: () => [],
    opens: (target) => target.includes('/invite/'),
    inviteRelays: () => [INVITES],
    connect: async (context) => {
      events = context;
      for (const c of Object.values(channels)) context.onConversation(c);
      return {
        create: async (input) => {
          founded.push(input);
          return { success: true, data: village };
        },
        leave: async ({ community }) => {
          for (const c of Object.values(channels)) {
            if (c.community?.id === community?.id) context.onLeft(c.id);
          }
          return { success: true, data: undefined };
        },
        preview: async (target, relays) => {
          previewed.push(relays);
          const known = target.includes('known') ? { joined: channels.general.id } : {};
          return { success: true, data: { title: 'Village', about: 'Nearby', ...known } };
        },
        open: async (target) => {
          joined.push(target);
          events?.onConversation(village);
          return { success: true, data: village };
        },
        send: async (_c, rumor) => {
          sent.push(rumor);
          return { success: true, data: undefined };
        },
        removals: {
          list: () => removals,
          dismiss: (community) => {
            removals = removals.filter((r) => r.community !== community);
            context.onChange();
          },
        },
        files: { attachments: () => [] } as never,
        stop: () => {},
        ...session,
      };
    },
  };
  const chat = await createChat({
    ...options,
    signer: { getPublicKey: async () => me } as never,
    transports: [transport],
  });
  let at = now() - 100;
  /** A message of `pubkey` arrives; each one second after the one before */
  const arrives = (pubkey: string, draft: MessageDraft, conversation = channels.general): Rumor => {
    at += 1;
    const rumor = makeRumor(
      { kind: draft.kind ?? 9, content: draft.content, tags: draft.tags ?? [], created_at: at },
      pubkey
    );
    events?.onMessage({ ...rumor, conversation: conversation.id });
    return rumor;
  };
  /** What the transport tells the chat */
  const tell = (): TransportEvents => {
    if (!events) throw new Error('Not connected');
    return events;
  };
  /** A moderator removes the user from a community */
  const remove = (from: RemovedFrom): void => {
    removals = [from];
    for (const c of Object.values(channels)) {
      if (c.community?.id === from.community) tell().onLeft(c.id);
    }
    tell().onChange();
  };
  const says = (pubkey: string, text: string, conversation?: Conversation) =>
    arrives(pubkey, textMessage(text), conversation);
  const replies = (pubkey: string, root: Rumor, text: string, to?: Rumor) =>
    arrives(pubkey, threadReply(root, { content: text }, to));
  return {
    chat,
    channels,
    village,
    founded,
    joined,
    previewed,
    sent,
    arrives,
    says,
    replies,
    tell,
    remove,
  };
}
