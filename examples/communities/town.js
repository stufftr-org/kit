/**
 * A pretend transport: a community with two channels and threads, all on this page: its messages
 * go to no relay (the chat only looks up its people's profiles, as always). It shows what a transport gives the chat for communities, threads and invite links;
 * a real one (e.g. Concord) does the same with relays.
 */

import { createChat, makeRumor, threadReply } from '../../stufftr-chat.js';

const person = (digit) => digit.repeat(64);
export const [ME, ANN, BEN] = ['a', 'b', 'c'].map(person);
export const INVITE = 'https://town.example/invite/village#the-secret';

const now = () => Math.floor(Date.now() / 1000);
const channel = (community, title, name) => ({
  id: `town:${community}:${name}`,
  transport: 'town',
  target: name,
  title: name,
  members: [ME, ANN, BEN],
  community: { id: community, title },
});
const general = channel('town', 'Town', 'general');
const music = channel('town', 'Town', 'music');
const square = channel('village', 'Village', 'square');

function townTransport() {
  let at = now() - 3600;
  let joined = false;
  const session = ({ onMessage, onConversation }) => {
    const add = (conversation, pubkey, { kind = 9, content, tags = [] }, time) => {
      at += 60;
      const rumor = makeRumor({ kind, content, tags, created_at: time ?? at }, pubkey);
      onMessage({ ...rumor, conversation: conversation.id });
      return rumor;
    };
    onConversation(general);
    onConversation(music);
    add(general, ANN, { content: 'Welcome to the town!' });
    const lunch = add(general, ME, { content: 'Lunch at the market today?' });
    const yes = add(general, BEN, threadReply(lunch, { content: 'Yes! At noon?' }));
    add(general, ANN, threadReply(lunch, { content: 'Half past, I have a meeting' }, yes));
    add(general, BEN, {
      kind: 7,
      content: '👍',
      tags: [
        ['e', lunch.id],
        ['p', ME],
        ['k', '9'],
      ],
    });
    const lost = add(general, ANN, { content: 'Has anyone seen a green umbrella?' });
    add(general, BEN, threadReply(lost, { content: 'There is one at the library' }));
    add(music, BEN, { content: 'Rehearsal on Friday, bring your instruments' });
    return {
      create: async () => ({ success: false, error: new Error('Not in this example') }),
      // What an invite link leads to, before joining
      preview: async () => ({
        success: true,
        data: {
          title: 'Village',
          about: 'The next one along the road',
          ...(joined ? { joined: square.id } : {}),
        },
      }),
      // Only called once the user clicked Join
      open: async () => {
        joined = true;
        onConversation(square);
        add(square, ANN, { content: 'Hello, new neighbour!' });
        return { success: true, data: square };
      },
      send: async (conversation, rumor) => {
        // Someone answers, so there is something to read
        if (rumor.kind === 9) {
          setTimeout(() => add(conversation, ANN, { content: 'Good to know' }, now()), 2000);
        }
        return { success: true, data: undefined };
      },
      files: { attachments: () => [] },
      stop: () => {},
    };
  };
  return {
    id: 'town',
    level: 'basic',
    capabilities: { create: [], invite: false, files: false, reactions: true, threads: true },
    textKind: 9,
    tagsFor: () => [],
    opens: (target) => target.startsWith('https://town.example/invite/'),
    connect: async (context) => session(context),
  };
}

export async function townChat() {
  const chat = await createChat({
    signer: { getPublicKey: async () => ME },
    transports: [townTransport()],
  });
  // Pretend people have no profiles
  await chat.setNickname(ANN, 'Ann');
  await chat.setNickname(BEN, 'Ben');
  return chat;
}
