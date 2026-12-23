/** Test helper: a pretend community with two channels, whose transport has threads */

import { createChat } from './chat';
import { textMessage } from './messages';
import { makeRumor, now } from './rumor';
import { threadReply } from './threads';
import type { ChatTransport, Conversation, MessageDraft, Rumor, TransportEvents } from './types';

export const [me, ann, ben] = ['1', '2', '3'].map((c) => c.repeat(64)) as [string, string, string];

const channel = (name: string): Conversation => ({
  id: `town:${name}`,
  transport: 'town',
  target: name,
  title: name,
  members: [me, ann, ben],
  community: { id: 'town', title: 'Town' },
});

export async function town() {
  let events: TransportEvents | undefined;
  const channels = { general: channel('general'), music: channel('music') };
  const sent: Rumor[] = [];
  const transport: ChatTransport = {
    id: 'town',
    level: 'basic',
    capabilities: { create: [], invite: false, files: false, reactions: true, threads: true },
    textKind: 9,
    tagsFor: () => [],
    opens: (target) => target.includes('/invite/'),
    connect: async (context) => {
      events = context;
      for (const c of Object.values(channels)) context.onConversation(c);
      return {
        create: async () => ({ success: false, error: new Error('No') }),
        open: async () => ({ success: true, data: channels.general }),
        send: async (_c, rumor) => {
          sent.push(rumor);
          return { success: true, data: undefined };
        },
        files: { attachments: () => [] } as never,
        stop: () => {},
      };
    },
  };
  const chat = await createChat({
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
  const says = (pubkey: string, text: string, conversation?: Conversation) =>
    arrives(pubkey, textMessage(text), conversation);
  const replies = (pubkey: string, root: Rumor, text: string, to?: Rumor) =>
    arrives(pubkey, threadReply(root, { content: text }, to));
  return { chat, channels, sent, arrives, says, replies };
}
