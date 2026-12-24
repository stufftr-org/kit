import { describe, expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { openConversation } from './openConversation';
import { hasPrivateSpace, isOneToOne } from './security';
import type { ChatTransport, Conversation } from './types';

const [me, bob] = ['1', '2'].map((c) => c.repeat(64)) as [string, string];
const LINK = 'https://chat.example.com/invite/naddr1abc#secret';

const conversation = (transport: string, extra: Partial<Conversation>): Conversation => ({
  id: `${transport}:1`,
  transport,
  target: '1',
  members: [me, bob],
  ...extra,
});

function setup() {
  const join = vi.fn();
  const transport = (
    id: string,
    create: ChatTransport['capabilities']['create'],
    of: Conversation,
    opens?: ChatTransport['opens']
  ): ChatTransport => ({
    id,
    level: 'basic',
    capabilities: { create, invite: false, files: false, reactions: false },
    textKind: 9,
    tagsFor: () => [],
    ...(opens ? { opens } : {}),
    connect: async ({ onConversation }) => {
      if (opens) onConversation(of);
      return {
        create: async () => ({ success: true, data: of }),
        open: async (target) => {
          join(id, target);
          return { success: true, data: of };
        },
        send: async () => ({ success: true, data: undefined }),
        files: {} as never,
        stop: () => {},
      };
    },
  });
  const channel = conversation('town', { title: 'general', community: { id: 'a', title: 'Town' } });
  const chat = createChat({
    signer: { getPublicKey: async () => me } as never,
    transports: [
      transport('town', [], channel, (target) => target.includes('/invite/')),
      transport('nip17', ['dm', 'group'], conversation('nip17', {})),
    ],
  });
  return { chat, channel, join };
}

describe("a community's channel", () => {
  it('is no chat with its members, even when only two are there', async () => {
    const { chat: made, channel } = setup();
    const chat = await made;
    expect(chat.conversation(channel.id)).toEqual(channel);
    expect(isOneToOne(channel)).toBe(false);
    expect(hasPrivateSpace(chat, channel)).toBe(false);
    const opened = await openConversation(chat, { members: [bob] });
    expect(opened).toMatchObject({ type: 'open', conversation: { transport: 'nip17' } });
  });

  it("isn't offered for a new chat with people", async () => {
    const chat = await setup().chat;
    const choice = await chat.choose([bob], { preferred: 'town' });
    expect(choice).toEqual({ type: 'use', transport: 'nip17', level: 'basic' });
  });
});

describe('an invite link', () => {
  it.each([undefined, 'auto', 'town', 'nip17'] as const)(
    'never joins by itself (transport: %s)',
    async (transport) => {
      const { chat, join } = setup();
      const request = { target: LINK, ...(transport ? { transport } : {}) };
      expect(await openConversation(await chat, request)).toEqual({
        type: 'notJoined',
        transport: 'town',
        target: LINK,
      });
      expect(join).not.toHaveBeenCalled();
    }
  );

  it('is refused where chats must be more secure than its transport', async () => {
    const chat = await setup().chat;
    const opened = await openConversation(chat, { target: LINK, minSecurity: 'high' });
    expect(opened).toEqual({ type: 'error', error: new Error('This chat is not secure enough') });
  });
});
